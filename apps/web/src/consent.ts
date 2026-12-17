/**
 * Tela de consentimento do servidor OAuth 2.1 do Supabase (BE-05), com onboarding.
 *
 * Fluxo: o cliente OAuth (ChatGPT) manda o usuário para `/oauth/consent?authorization_id=…`. A página
 * exige login, mostra quem pede acesso e para onde volta, e só aprova se o destino estiver na lista
 * (S-01). Na aprovação, grava primeiro as escolhas do onboarding (consentimentos independentes, meta
 * e data) com a sessão própria do titular — conceder consentimento só é possível aqui ou no portal
 * (ADR-19) — e só então aprova. Se gravar falhar, não aprova.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { applyPlan, getProfile } from "./api.ts";
import { el, render, showError } from "./dom.ts";
import { onboardingFields } from "./forms.ts";
import { isAllowedRedirect, planOnboarding } from "./policy.ts";

function hostOf(uri: string): string {
  try {
    return new URL(uri).host;
  } catch {
    return uri;
  }
}

export async function renderConsent(
  supabase: SupabaseClient,
  authorizationId: string,
  allowedHosts: readonly string[],
): Promise<void> {
  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
  if (error || !data) {
    showError(
      "Pedido de autorização inválido",
      "O pedido expirou ou não existe. Tente de novo pelo aplicativo.",
    );
    return;
  }
  if ("redirect_url" in data) {
    // Consentimento já concedido antes a este cliente: o Supabase devolve o redirect direto.
    window.location.assign(data.redirect_url);
    return;
  }

  const destination = hostOf(data.redirect_uri);
  if (!isAllowedRedirect(data.redirect_uri, allowedHosts)) {
    render(
      el("h1", { textContent: "Destino não permitido" }),
      el("p", {
        textContent: `Um aplicativo pediu acesso à sua conta para devolver o resultado em ${destination}, que não está entre os destinos aceitos. Por segurança, este pedido não pode ser aprovado. Se você não iniciou este pedido, apenas feche esta página.`,
      }),
    );
    return;
  }

  const profile = await getProfile(supabase);
  if (!profile.ok) {
    showError("Não foi possível carregar sua conta", profile.error.message);
    return;
  }
  const onboarding = onboardingFields(profile.data);
  const scopes = data.scope.split(" ").filter(Boolean);
  const approve = el("button", {
    type: "button",
    className: "primary",
    textContent: "Permitir acesso",
  });
  const deny = el("button", { type: "button", textContent: "Negar" });
  const feedback = el("p", { className: "error", role: "alert" });

  const setBusy = (busy: boolean) => {
    approve.disabled = busy;
    deny.disabled = busy;
  };

  approve.addEventListener("click", async () => {
    setBusy(true);
    feedback.textContent = "";
    const saved = await applyPlan(supabase, planOnboarding(profile.data, onboarding.read()));
    if (!saved.ok) {
      feedback.textContent = `Suas escolhas não foram salvas, então o acesso não foi aprovado: ${saved.error.message}`;
      setBusy(false);
      return;
    }
    const result = await supabase.auth.oauth.approveAuthorization(authorizationId);
    if (result.error) {
      feedback.textContent = "Não foi possível registrar a aprovação. Tente de novo.";
      setBusy(false);
    }
    // Sem erro, o supabase-js redireciona o navegador para o aplicativo.
  });
  deny.addEventListener("click", async () => {
    setBusy(true);
    const result = await supabase.auth.oauth.denyAuthorization(authorizationId);
    if (result.error) {
      feedback.textContent = "Não foi possível registrar a decisão. Tente de novo.";
      setBusy(false);
    }
  });

  render(
    el("h1", { textContent: "Conectar sua conta" }),
    el("p", {}, [
      el("strong", { textContent: data.client.name || "Aplicativo sem nome" }),
      " quer acessar sua conta do TCF Canada Writing Coach.",
    ]),
    el("dl", {}, [
      el("dt", { textContent: "Conta" }),
      el("dd", { textContent: data.user.email ?? "conta sem e-mail" }),
      el("dt", { textContent: "Volta para" }),
      el("dd", { textContent: destination }),
      el("dt", { textContent: "Permissões" }),
      el("dd", { textContent: scopes.length ? scopes.join(", ") : "nenhuma além do login" }),
    ]),
    el("p", {
      className: "warning",
      textContent:
        "Só permita se você iniciou este pedido agora, no ChatGPT. O nome do aplicativo é informado por ele mesmo; o destino acima é conferido.",
    }),
    onboarding.node,
    el("div", { className: "actions" }, [approve, deny]),
    feedback,
  );
}
