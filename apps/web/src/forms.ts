/**
 * Formulários compartilhados: login e bloco de onboarding (consentimentos independentes, meta e data).
 * Todo conteúdo externo entra como texto (nunca innerHTML).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProfileView } from "@tcf/schemas";
import { el, render } from "./dom.ts";
import type { OnboardingChoice } from "./policy.ts";

export const POLICY_NOTICE =
  "Política de privacidade em rascunho (versão 0.1.0): o serviço está em construção. Use apenas dados fictícios.";

export function renderLogin(
  supabase: SupabaseClient,
  options: { returnTo: string; title: string; subtitle: string; passwordLogin: boolean },
): void {
  const feedback = el("p", { className: "error", role: "alert" });
  const google = el("button", {
    type: "button",
    className: "primary",
    textContent: "Entrar com Google",
  });
  google.addEventListener("click", async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: options.returnTo },
    });
    if (error) feedback.textContent = "Login com Google indisponível no momento.";
  });

  const children: Node[] = [
    el("h1", { textContent: options.title }),
    el("p", { textContent: options.subtitle }),
    el("div", { className: "actions" }, [google]),
  ];

  // Só no stack local e no projeto de teste (usuários sintéticos). Em produção, apenas Google.
  if (options.passwordLogin) {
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
    const form = el("form", {}, [
      el("label", {}, ["E-mail (ambiente de teste)", email]),
      el("label", {}, ["Senha", password]),
      el("button", { type: "submit", textContent: "Entrar com senha" }),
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
      window.location.assign(options.returnTo);
    });
    children.push(form);
  }
  children.push(feedback);
  render(...children);
}

/** Bloco de onboarding preenchido com o estado atual; devolve o leitor da escolha. */
export function onboardingFields(view: ProfileView): {
  node: HTMLElement;
  read: () => OnboardingChoice;
} {
  const granted = (purpose: string) =>
    view.consents.find((c) => c.purpose === purpose)?.granted ?? false;
  const storage = el("input", {
    type: "checkbox",
    id: "consent-storage",
    checked: granted("storage"),
  });
  const analytics = el("input", {
    type: "checkbox",
    id: "consent-analytics",
    checked: granted("analytics"),
  });
  const target = el("select", { id: "target-nclc" }, [
    el("option", { value: "", textContent: "Sem meta definida" }),
    ...[4, 5, 6, 7, 8, 9, 10].map((n) =>
      el("option", { value: String(n), textContent: `NCLC ${n}` }),
    ),
  ]);
  target.value = view.profile.target_nclc === null ? "" : String(view.profile.target_nclc);
  const examDate = el("input", {
    type: "date",
    id: "exam-date",
    value: view.profile.exam_date ?? "",
  });

  const node = el("fieldset", {}, [
    el("legend", { textContent: "Suas escolhas (pode mudar depois na página da conta)" }),
    el("label", { htmlFor: "consent-storage", className: "check" }, [
      storage,
      " Guardar minhas produções, correções e avaliações nesta conta, para consultar o histórico e " +
        "acompanhar a evolução. Sem isso, a correção no ChatGPT continua funcionando, mas nada é salvo.",
    ]),
    el("label", { htmlFor: "consent-analytics", className: "check" }, [
      analytics,
      " Contribuir para estatísticas de uso anônimas e agregadas (só grupos de pelo menos 10 pessoas). " +
        "Independente do armazenamento.",
    ]),
    el("label", { htmlFor: "target-nclc" }, ["Meta NCLC em Expression écrite (opcional)", target]),
    el("label", { htmlFor: "exam-date" }, ["Data prevista da prova (opcional)", examDate]),
    el("p", { className: "warning", textContent: POLICY_NOTICE }),
  ]);

  return {
    node,
    read: () => ({
      storage: storage.checked,
      analytics: analytics.checked,
      target_nclc: target.value === "" ? null : Number(target.value),
      exam_date: examDate.value || null,
    }),
  };
}
