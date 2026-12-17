/**
 * apps/web (BE-05): login, tela de consentimento OAuth com onboarding (/oauth/consent) e conta (/).
 * O bundle só contém a URL do projeto, a chave publicável e a lista de destinos: quem protege os
 * dados é a RLS e as funções do schema api.
 */
import { createClient } from "@supabase/supabase-js";
import { renderAccount } from "./account.ts";
import { renderConsent } from "./consent.ts";
import { showError } from "./dom.ts";
import { renderLogin } from "./forms.ts";
import { parseHosts } from "./policy.ts";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const PASSWORD_LOGIN = import.meta.env.VITE_PASSWORD_LOGIN === "true";
const ALLOWED_HOSTS = parseHosts(import.meta.env.VITE_OAUTH_REDIRECT_HOSTS);

async function main(): Promise<void> {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    showError(
      "Configuração ausente",
      "VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY não foram definidos no build.",
    );
    return;
  }
  const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true },
  });
  const { data } = await supabase.auth.getSession();

  if (window.location.pathname === "/oauth/consent") {
    const authorizationId = new URLSearchParams(window.location.search).get("authorization_id");
    if (!authorizationId) {
      showError("Pedido incompleto", "Falta o parâmetro authorization_id.");
      return;
    }
    if (!data.session) {
      // Volta para esta mesma página depois do login, sem o `code` do retorno do Google.
      const returnTo = new URL(window.location.pathname, window.location.origin);
      returnTo.searchParams.set("authorization_id", authorizationId);
      renderLogin(supabase, {
        returnTo: returnTo.toString(),
        title: "Entrar para continuar",
        subtitle: "Um aplicativo pediu acesso à sua conta do TCF Canada Writing Coach.",
        passwordLogin: PASSWORD_LOGIN,
      });
      return;
    }
    await renderConsent(supabase, authorizationId, ALLOWED_HOSTS);
    return;
  }

  if (!data.session) {
    renderLogin(supabase, {
      returnTo: `${window.location.origin}/`,
      title: "TCF Canada Writing Coach",
      subtitle: "Entre para ver e mudar seus consentimentos, sua meta e a data da prova.",
      passwordLogin: PASSWORD_LOGIN,
    });
    return;
  }
  await renderAccount(supabase, data.session.user.email ?? "conta sem e-mail");
}

void main();
