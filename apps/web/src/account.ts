/**
 * Página da conta: consentimentos (conceder e revogar, cada finalidade independente), meta e data da
 * prova (BE-05); aplicativos conectados, exportação e exclusão da conta (BE-08). O portal do
 * histórico entra no E3.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { ACCOUNT_DELETION_CONFIRMATION } from "@tcf/schemas";
import { applyPlan, deleteAccount, exportMyData, getProfile, importRecords } from "./api.ts";
import { el, render, showError } from "./dom.ts";
import { onboardingFields } from "./forms.ts";
import { IMPORT_MAX_RECORDS, outcomeText, parseImportFile } from "./import.ts";
import { planOnboarding } from "./policy.ts";

function download(name: string, content: unknown): void {
  const blob = new Blob([JSON.stringify(content, null, 2)], { type: "application/json" });
  const link = el("a", { href: URL.createObjectURL(blob), download: name });
  link.click();
  URL.revokeObjectURL(link.href);
}

async function connectedApps(supabase: SupabaseClient): Promise<HTMLElement> {
  const box = el("div");
  const { data, error } = await supabase.auth.oauth.listGrants();
  if (error || !data) {
    box.append(
      el("p", {
        className: "error",
        textContent: "Não foi possível listar os aplicativos conectados.",
      }),
    );
    return box;
  }
  if (data.length === 0) {
    box.append(el("p", { textContent: "Nenhum aplicativo conectado." }));
    return box;
  }
  for (const grant of data) {
    const revoke = el("button", { type: "button", textContent: "Desconectar" });
    const status = el("span", { role: "status" });
    revoke.addEventListener("click", async () => {
      revoke.disabled = true;
      const result = await supabase.auth.oauth.revokeGrant({ clientId: grant.client.id });
      status.textContent = result.error
        ? " Não foi possível desconectar."
        : " Desconectado: o aplicativo perdeu o acesso.";
      if (result.error) revoke.disabled = false;
    });
    box.append(
      el("p", {}, [
        // Nome informado pelo próprio aplicativo: texto não confiável, exibido como texto.
        el("strong", { textContent: grant.client.name || "Aplicativo sem nome" }),
        ` — conectado em ${new Date(grant.granted_at).toLocaleDateString("pt-BR")} `,
        revoke,
        status,
      ]),
    );
  }
  return box;
}

export async function renderAccount(
  supabase: SupabaseClient,
  email: string,
  header?: () => Node,
): Promise<void> {
  const profile = await getProfile(supabase);
  if (!profile.ok) {
    showError("Não foi possível carregar sua conta", profile.error.message);
    return;
  }
  const fields = onboardingFields(profile.data);
  const save = el("button", {
    type: "button",
    className: "primary",
    textContent: "Salvar escolhas",
  });
  const status = el("p", { role: "status" });
  save.addEventListener("click", async () => {
    save.disabled = true;
    status.textContent = "Salvando…";
    const plan = planOnboarding(profile.data, fields.read());
    if (plan.consents.length === 0 && plan.profilePatch === null) {
      status.textContent = "Nada mudou.";
      save.disabled = false;
      return;
    }
    const result = await applyPlan(supabase, plan);
    if (!result.ok) {
      status.textContent = `Não foi salvo: ${result.error.message}`;
      save.disabled = false;
      return;
    }
    await renderAccount(supabase, email, header);
  });

  const exportButton = el("button", { type: "button", textContent: "Exportar meus dados (JSON)" });
  const exportStatus = el("p", { role: "status" });
  exportButton.addEventListener("click", async () => {
    exportStatus.textContent = "Preparando…";
    const result = await exportMyData(supabase);
    if (!result.ok) {
      exportStatus.textContent = `Não foi possível exportar: ${result.error.message}`;
      return;
    }
    download(`tcf-writing-coach-dados-${new Date().toISOString().slice(0, 10)}.json`, result.data);
    exportStatus.textContent = "Arquivo gerado no seu navegador.";
  });

  // Importação (TRK-09): valida tudo antes de gravar; resultado por registro, sem falso "salvo".
  const importText = el("textarea", { id: "import-text", rows: 6, spellcheck: false });
  const importFile = el("input", {
    type: "file",
    id: "import-file",
    accept: "application/json,.json",
  });
  const importButton = el("button", { type: "button", textContent: "Validar e importar" });
  const importStatus = el("div", { role: "status" });
  importFile.addEventListener("change", async () => {
    const file = importFile.files?.[0];
    if (file) importText.value = await file.text();
  });
  importButton.addEventListener("click", async () => {
    importButton.disabled = true;
    const parsed = parseImportFile(importText.value);
    if (!parsed.ok) {
      importStatus.replaceChildren(
        el("p", { className: "error", textContent: "Nada foi importado. Corrija o arquivo:" }),
        el(
          "ul",
          {},
          parsed.errors.map((e) => el("li", { textContent: e })),
        ),
      );
      importButton.disabled = false;
      return;
    }
    importStatus.replaceChildren(el("p", { textContent: "Importando…" }));
    const outcomes = await importRecords(supabase, parsed.payloads);
    importStatus.replaceChildren(
      el("p", {
        textContent: `${outcomes.filter((o) => o.status !== "not_saved").length} de ${parsed.payloads.length} registro(s) confirmado(s) como salvos.`,
      }),
      el(
        "ul",
        {},
        outcomes.map((o) => el("li", { textContent: outcomeText(o) })),
      ),
    );
    importButton.disabled = false;
  });

  const confirmation = el("input", {
    type: "text",
    id: "delete-confirmation",
    autocomplete: "off",
  });
  const deleteButton = el("button", { type: "button", textContent: "Excluir minha conta" });
  const deleteStatus = el("p", { role: "alert" });
  deleteButton.addEventListener("click", async () => {
    deleteButton.disabled = true;
    const result = await deleteAccount(supabase, confirmation.value.trim());
    if (!result.ok) {
      deleteStatus.textContent = result.error.message;
      deleteButton.disabled = false;
      return;
    }
    await supabase.auth.signOut();
    showError(
      "Conta excluída",
      "Seus dados foram apagados deste serviço e os aplicativos conectados perderam o acesso. Cópias de segurança expiram em até 30 dias. O histórico das conversas no ChatGPT não é apagado por aqui.",
    );
  });

  const logout = el("button", { type: "button", textContent: "Sair" });
  logout.addEventListener("click", async () => {
    await supabase.auth.signOut();
    window.location.assign("/");
  });

  render(
    ...(header ? [header()] : []),
    el("h1", { textContent: "Sua conta" }),
    el("p", {}, [`Conectado como ${email}. `, logout]),
    fields.node,
    el("div", { className: "actions" }, [save]),
    status,
    el("h2", { textContent: "Aplicativos conectados" }),
    await connectedApps(supabase),
    el("h2", { textContent: "Exportar" }),
    el("p", {
      textContent: "Baixe uma cópia completa dos seus dados antes de excluir qualquer coisa.",
    }),
    exportButton,
    exportStatus,
    el("h2", { textContent: "Importar registro recuperável" }),
    el("p", {
      textContent: `Quando o ChatGPT não confirma uma gravação, ele entrega o registro em JSON. Cole aqui ou escolha o arquivo (até ${IMPORT_MAX_RECORDS} registros). O registro fica marcado como importado manualmente; importar de novo não duplica.`,
    }),
    el("label", { htmlFor: "import-file" }, ["Arquivo JSON ", importFile]),
    el("label", { htmlFor: "import-text" }, ["Ou cole o JSON", importText]),
    importButton,
    importStatus,
    el("h2", { textContent: "Excluir a conta" }),
    el("p", {
      className: "warning",
      textContent:
        "Exclusão definitiva de todas as produções, avaliações, resultados, consentimentos e da própria conta. Exporte antes se quiser guardar uma cópia.",
    }),
    el("label", { htmlFor: "delete-confirmation" }, [
      `Para confirmar, digite ${ACCOUNT_DELETION_CONFIRMATION}`,
      confirmation,
    ]),
    deleteButton,
    deleteStatus,
  );
}
