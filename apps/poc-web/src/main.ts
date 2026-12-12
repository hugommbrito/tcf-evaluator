/**
 * PoC E0 — tela de consentimento do servidor OAuth 2.1 do Supabase (POC-04).
 *
 * Fluxo: o cliente OAuth (ChatGPT, MCP Inspector, script de teste) manda o usuário para
 * `/oauth/consent?authorization_id=…`. A página exige login, mostra quem está pedindo acesso
 * e grava a decisão (aprovar ou negar) no Supabase, que devolve o redirect para o cliente.
 *
 * Segurança:
 *   - Nome do cliente e redirect_uri vêm do registro dinâmico (DCR): qualquer um pode registrar.
 *     São tratados como texto não confiável (nunca innerHTML) e o domínio de destino fica visível.
 *   - O bundle só contém URL do projeto e chave publicável; quem protege os dados é a RLS.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("#app ausente");
const root: HTMLElement = app;

type Child = Node | string;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  children: Child[] = [],
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function render(...children: Child[]): void {
  root.replaceChildren(...children);
}

function showError(title: string, detail: string): void {
  render(el("h1", { textContent: title }), el("p", { className: "error", textContent: detail }));
}

function hostOf(uri: string): string {
  try {
    return new URL(uri).host;
  } catch {
    return uri;
  }
}

function renderLogin(supabase: SupabaseClient, returnTo: string): void {
  const email = el("input", {
    type: "email",
    name: "email",
    required: true,
    autocomplete: "email",
  });
  const password = el("input", {
    type: "password",
    name: "password",
    required: true,
    autocomplete: "current-password",
  });
  const feedback = el("p", { className: "error", role: "alert" });

  const form = el("form", {}, [
    el("label", {}, ["E-mail", email]),
    el("label", {}, ["Senha", password]),
    el("button", { type: "submit", className: "primary", textContent: "Entrar" }),
    feedback,
  ]);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    feedback.textContent = "";
    const { error } = await supabase.auth.signInWithPassword({
      email: email.value,
      password: password.value,
    });
    if (error) {
      feedback.textContent = "Não foi possível entrar. Confira e-mail e senha.";
      return;
    }
    window.location.assign(returnTo);
  });

  const google = el("button", { type: "button", textContent: "Entrar com Google" });
  google.addEventListener("click", async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: returnTo },
    });
    if (error) feedback.textContent = "Login com Google indisponível no momento.";
  });

  render(
    el("h1", { textContent: "Entrar para continuar" }),
    el("p", { textContent: "Um aplicativo pediu acesso à sua conta da PoC." }),
    form,
    el("div", { className: "actions" }, [google]),
  );
}

async function renderConsent(supabase: SupabaseClient, authorizationId: string): Promise<void> {
  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
  if (error || !data) {
    showError(
      "Pedido de autorização inválido",
      "O pedido expirou ou não existe. Tente de novo pelo aplicativo.",
    );
    return;
  }
  if ("redirect_url" in data) {
    // Consentimento já concedido antes: o Supabase devolve o redirect direto.
    window.location.assign(data.redirect_url);
    return;
  }

  const scopes = data.scope.split(" ").filter(Boolean);
  const approve = el("button", {
    type: "button",
    className: "primary",
    textContent: "Permitir acesso",
  });
  const deny = el("button", { type: "button", textContent: "Negar" });
  const feedback = el("p", { className: "error", role: "alert" });

  const decide = async (action: "approve" | "deny") => {
    approve.disabled = true;
    deny.disabled = true;
    const result =
      action === "approve"
        ? await supabase.auth.oauth.approveAuthorization(authorizationId)
        : await supabase.auth.oauth.denyAuthorization(authorizationId);
    if (result.error) {
      feedback.textContent = "Não foi possível registrar a decisão. Tente de novo.";
      approve.disabled = false;
      deny.disabled = false;
    }
    // Sem erro, o supabase-js redireciona o navegador para o cliente OAuth.
  };
  approve.addEventListener("click", () => void decide("approve"));
  deny.addEventListener("click", () => void decide("deny"));

  render(
    el("h1", { textContent: "Autorizar acesso" }),
    el("p", {}, [
      el("strong", { textContent: data.client.name || "Aplicativo sem nome" }),
      " quer acessar sua conta da PoC.",
    ]),
    el("dl", {}, [
      el("dt", { textContent: "Conta" }),
      el("dd", { textContent: data.user.email }),
      el("dt", { textContent: "Volta para" }),
      el("dd", { textContent: hostOf(data.redirect_uri) }),
      el("dt", { textContent: "Permissões" }),
      el("dd", { textContent: scopes.length ? scopes.join(", ") : "nenhuma além do login" }),
    ]),
    el("p", {
      className: "warning",
      textContent:
        "Só permita se você iniciou este pedido agora e reconhece o domínio de destino. O nome do aplicativo é informado por ele mesmo.",
    }),
    el("div", { className: "actions" }, [approve, deny]),
    feedback,
  );
}

async function renderHome(supabase: SupabaseClient): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const children: Child[] = [
    el("h1", { textContent: "TCF Writing Coach — PoC" }),
    el("p", {
      textContent: "Página técnica da prova de conceito. Não há nada para usar aqui ainda.",
    }),
  ];
  if (data.session) {
    const logout = el("button", { type: "button", textContent: "Sair" });
    logout.addEventListener("click", async () => {
      await supabase.auth.signOut();
      window.location.reload();
    });
    children.push(
      el("p", { textContent: `Sessão ativa: ${data.session.user.email ?? "sem e-mail"}` }),
      logout,
    );
  }
  render(...children);
}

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

  if (window.location.pathname !== "/oauth/consent") {
    await renderHome(supabase);
    return;
  }

  const authorizationId = new URLSearchParams(window.location.search).get("authorization_id");
  if (!authorizationId) {
    showError("Pedido incompleto", "Falta o parâmetro authorization_id.");
    return;
  }

  // Volta para esta mesma página depois do login, sem o `code` do retorno do Google.
  const returnTo = new URL(window.location.pathname, window.location.origin);
  returnTo.searchParams.set("authorization_id", authorizationId);

  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    renderLogin(supabase, returnTo.toString());
    return;
  }
  await renderConsent(supabase, authorizationId);
}

void main();
