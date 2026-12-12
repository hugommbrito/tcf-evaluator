/**
 * POC-12 — portal mínimo para quem não usa o MCP (T0-10): lista os registros do próprio titular,
 * importa um arquivo JSON validado e exporta no mesmo formato. Sem IA própria.
 *
 * - Leitura direto da tabela com a sessão do usuário: a RLS limita ao titular.
 * - Importação pelo mesmo RPC idempotente do MCP; o banco marca a origem como `manual_import`
 *   (a sessão do portal não tem `client_id`), sem depender do que o arquivo diz.
 * - O arquivo é validado pelo contrato compartilhado: titular, id, data ou origem no arquivo são
 *   rejeitados.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  POC_IMPORT_MAX_BYTES,
  POC_IMPORT_VERSION,
  PocImportFile,
  SaveTestAssessmentOutput,
  toPocImportFile,
} from "@tcf/poc-contracts";
import { el, render } from "./dom.ts";

type Row = {
  id: string;
  request_id: string;
  task: number;
  score: number;
  created_at: string;
  source: "mcp" | "manual_import" | null;
};

const SOURCE_LABEL: Record<string, string> = {
  mcp: "ChatGPT (MCP)",
  manual_import: "Importado no portal",
};

const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

function cell(text: string): HTMLTableCellElement {
  return el("td", { textContent: text });
}

function table(rows: Row[]): HTMLElement {
  if (rows.length === 0) return el("p", { textContent: "Nenhuma avaliação de teste ainda." });
  const head = el(
    "tr",
    {},
    ["Data", "Tarefa", "Nota", "Origem"].map((label) =>
      el("th", { scope: "col", textContent: label }),
    ),
  );
  const body = rows.map((row) =>
    el("tr", {}, [
      cell(dateFormat.format(new Date(row.created_at))),
      cell(`Tâche ${row.task}`),
      cell(`${row.score}/20`),
      cell(row.source ? (SOURCE_LABEL[row.source] ?? row.source) : "Anterior à marcação"),
    ]),
  );
  return el("table", {}, [head, ...body]);
}

export async function renderPortal(supabase: SupabaseClient, email: string): Promise<void> {
  const listBox = el("div");
  const listStatus = el("p", { className: "status", role: "status" });
  let rows: Row[] = [];

  async function load(): Promise<void> {
    listStatus.textContent = "Carregando…";
    const { data, error } = await supabase
      .from("poc_assessments")
      .select("id, request_id, task, score, created_at, source")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(50);
    if (error) {
      listStatus.textContent = "Não foi possível carregar agora.";
      return;
    }
    rows = data as Row[];
    listBox.replaceChildren(table(rows));
    listStatus.textContent = `${rows.length} registro(s), mais recentes primeiro (até 50).`;
  }

  const refresh = el("button", { type: "button", textContent: "Atualizar" });
  refresh.addEventListener("click", () => void load());

  const exportButton = el("button", { type: "button", textContent: "Exportar JSON" });
  exportButton.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(toPocImportFile(rows), null, 2)], {
      type: "application/json",
    });
    const link = el("a", {
      href: URL.createObjectURL(blob),
      download: `tcf-poc-avaliacoes-${new Date().toISOString().slice(0, 10)}.json`,
    });
    link.click();
    URL.revokeObjectURL(link.href);
  });

  // Importação ------------------------------------------------------------------------------------
  const textarea = el("textarea", { id: "import-json", rows: 8, spellcheck: false });
  const fileInput = el("input", {
    id: "import-file",
    type: "file",
    accept: "application/json,.json",
  });
  const importStatus = el("div", { role: "status" });
  const importButton = el("button", {
    type: "button",
    className: "primary",
    textContent: "Validar e importar",
  });

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    if (file.size > POC_IMPORT_MAX_BYTES) {
      importStatus.replaceChildren(
        el("p", { className: "error", textContent: "Arquivo grande demais (máx. 100 KB)." }),
      );
      return;
    }
    textarea.value = await file.text();
  });

  importButton.addEventListener("click", async () => {
    importStatus.replaceChildren();
    if (textarea.value.length > POC_IMPORT_MAX_BYTES) {
      importStatus.replaceChildren(
        el("p", { className: "error", textContent: "Conteúdo grande demais (máx. 100 KB)." }),
      );
      return;
    }
    let raw: unknown;
    try {
      raw = JSON.parse(textarea.value);
    } catch {
      importStatus.replaceChildren(
        el("p", { className: "error", textContent: "Não é um JSON válido." }),
      );
      return;
    }
    const parsed = PocImportFile.safeParse(raw);
    if (!parsed.success) {
      importStatus.replaceChildren(
        el("p", { className: "error", textContent: "Arquivo recusado. Nada foi importado:" }),
        el(
          "ul",
          {},
          parsed.error.issues
            .slice(0, 10)
            .map((issue) =>
              el("li", { textContent: `${issue.path.join(".") || "(raiz)"}: ${issue.message}` }),
            ),
        ),
      );
      return;
    }

    importButton.disabled = true;
    const results: HTMLLIElement[] = [];
    for (const [index, record] of parsed.data.records.entries()) {
      const label = `Registro ${index + 1} (Tâche ${record.task}, ${record.score}/20)`;
      const { data, error } = await supabase
        .rpc("save_test_assessment", {
          p_request_id: record.request_id,
          p_task: record.task,
          p_score: record.score,
        })
        .single();
      let outcome: string;
      if (error) {
        outcome =
          error.message === "IDEMPOTENCY_CONFLICT"
            ? "conflito: este request_id já existe com outros valores"
            : "erro ao gravar; tente de novo";
      } else {
        const saved = SaveTestAssessmentOutput.safeParse(data);
        outcome = !saved.success
          ? "resposta inesperada do servidor"
          : saved.data.status === "saved"
            ? "importado"
            : "já existia (nada duplicado)";
      }
      results.push(el("li", { textContent: `${label}: ${outcome}` }));
    }
    importButton.disabled = false;
    importStatus.replaceChildren(
      el("p", { textContent: "Resultado da importação:" }),
      el("ul", {}, results),
    );
    await load();
  });

  const logout = el("button", { type: "button", textContent: "Sair" });
  logout.addEventListener("click", async () => {
    await supabase.auth.signOut();
    window.location.assign("/");
  });

  render(
    el("h1", { textContent: "Portal da PoC — avaliações de teste" }),
    el("p", {}, [`Conectado como ${email}. `, logout]),
    el("p", {
      className: "warning",
      textContent:
        "Prova de conceito: use só dados fictícios. Este portal não corrige textos e não usa IA.",
    }),
    el("h2", { textContent: "Minhas avaliações" }),
    el("div", { className: "row" }, [refresh, exportButton]),
    listStatus,
    listBox,
    el("h2", { textContent: "Importar JSON" }),
    el("p", {
      textContent: `Formato: {"schema_version": "${POC_IMPORT_VERSION}", "records": [{"request_id": "<uuid>", "task": 1-3, "score": 0-20}]}. Reimportar o mesmo arquivo não duplica.`,
    }),
    el("label", { htmlFor: "import-file" }, ["Arquivo .json", fileInput]),
    el("label", { htmlFor: "import-json" }, ["Ou cole o conteúdo", textarea]),
    importButton,
    importStatus,
  );
  await load();
}
