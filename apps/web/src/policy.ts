/**
 * Regras puras da tela de consentimento e do onboarding (testadas em policy.test.ts).
 */
import type { ConsentPurpose, ProfileView, UpdateProfileInput } from "@tcf/schemas";

/**
 * S-01: o registro dinâmico de clientes é aberto, então qualquer um registra um cliente com nome e
 * destino escolhidos por ele. Só aprovamos se o destino for um host da lista (padrão: chatgpt.com).
 * HTTPS obrigatório; HTTP só para loopback (stack local e testes).
 */
export function isAllowedRedirect(uri: string, allowedHosts: readonly string[]): boolean {
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  const loopback = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) return false;
  return allowedHosts.includes(url.host) || allowedHosts.includes(url.hostname);
}

export function parseHosts(value: string | undefined): string[] {
  const hosts = (value ?? "chatgpt.com")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  return hosts.length ? hosts : ["chatgpt.com"];
}

/** O que o titular escolheu no formulário de onboarding. */
export type OnboardingChoice = {
  storage: boolean;
  analytics: boolean;
  target_nclc: number | null;
  exam_date: string | null;
};

export type OnboardingPlan = {
  consents: Array<{ purpose: ConsentPurpose; granted: boolean }>;
  profilePatch: UpdateProfileInput | null;
};

/**
 * Só grava o que mudou: decisões de consentimento novas (cada finalidade independente) e os campos do
 * perfil alterados. Nunca presume meta (PRD §3.1).
 */
export function planOnboarding(current: ProfileView, choice: OnboardingChoice): OnboardingPlan {
  const consents: OnboardingPlan["consents"] = [];
  for (const purpose of ["storage", "analytics"] as const) {
    const state = current.consents.find((c) => c.purpose === purpose);
    const wanted = choice[purpose];
    // Sem decisão registrada, só grava se o titular marcou (não registra recusa que ele não fez).
    if (state?.recorded_at == null ? wanted : state.granted !== wanted) {
      consents.push({ purpose, granted: wanted });
    }
  }
  const patch: Record<string, unknown> = {};
  if (choice.target_nclc !== current.profile.target_nclc) patch["target_nclc"] = choice.target_nclc;
  if ((choice.exam_date || null) !== current.profile.exam_date)
    patch["exam_date"] = choice.exam_date || null;
  return {
    consents,
    profilePatch: Object.keys(patch).length ? (patch as UpdateProfileInput) : null,
  };
}
