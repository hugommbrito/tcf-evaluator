import type { ProfileView } from "@tcf/schemas";
import { describe, expect, it } from "vitest";
import { isAllowedRedirect, parseHosts, planOnboarding } from "./policy.ts";

describe("isAllowedRedirect (S-01)", () => {
  const hosts = ["chatgpt.com"];

  it.each([
    "https://chatgpt.com/connector/oauth/abc123",
    "https://chatgpt.com/connector/oauth/abc123?state=x",
  ])("aceita %s", (uri) => {
    expect(isAllowedRedirect(uri, hosts)).toBe(true);
  });

  it.each([
    ["host fora da lista", "https://evil.example/callback"],
    ["subdomínio parecido", "https://chatgpt.com.evil.example/cb"],
    ["subdomínio não listado", "https://x.chatgpt.com/cb"],
    ["http fora do loopback", "http://chatgpt.com/cb"],
    ["credenciais na URL", "https://user:pass@chatgpt.com/cb"],
    ["esquema estranho", "javascript:alert(1)"],
    ["URL inválida", "não é url"],
  ])("recusa %s", (_label, uri) => {
    expect(isAllowedRedirect(uri, hosts)).toBe(false);
  });

  it("loopback http só se o host estiver na lista (stack local)", () => {
    expect(isAllowedRedirect("http://localhost:8976/callback", ["localhost:8976"])).toBe(true);
    expect(isAllowedRedirect("http://localhost:8976/callback", hosts)).toBe(false);
  });

  it("lista padrão é chatgpt.com", () => {
    expect(parseHosts(undefined)).toEqual(["chatgpt.com"]);
    expect(parseHosts(" ChatGPT.com , localhost:8976 ")).toEqual(["chatgpt.com", "localhost:8976"]);
    expect(parseHosts(" , ")).toEqual(["chatgpt.com"]);
  });
});

describe("planOnboarding", () => {
  const fresh: ProfileView = {
    profile: { locale: "pt-BR", target_nclc: null, exam_date: null, updated_at: null },
    consents: [
      { purpose: "storage", granted: false, policy_version: null, recorded_at: null },
      { purpose: "analytics", granted: false, policy_version: null, recorded_at: null },
    ],
  };

  it("sem nada marcado num perfil novo, não grava nada", () => {
    expect(
      planOnboarding(fresh, {
        storage: false,
        analytics: false,
        target_nclc: null,
        exam_date: null,
      }),
    ).toEqual({ consents: [], profilePatch: null });
  });

  it("finalidades independentes: só armazenamento", () => {
    const plan = planOnboarding(fresh, {
      storage: true,
      analytics: false,
      target_nclc: null,
      exam_date: null,
    });
    expect(plan.consents).toEqual([{ purpose: "storage", granted: true }]);
  });

  it("meta e data só quando informadas", () => {
    const plan = planOnboarding(fresh, {
      storage: false,
      analytics: false,
      target_nclc: 7,
      exam_date: "2027-03-15",
    });
    expect(plan.profilePatch).toEqual({ target_nclc: 7, exam_date: "2027-03-15" });
  });

  it("desmarcar um consentimento já concedido registra a revogação", () => {
    const granted: ProfileView = {
      ...fresh,
      consents: [
        {
          purpose: "storage",
          granted: true,
          policy_version: "0.1.0",
          recorded_at: "2026-12-16T20:00:00+00:00",
        },
        fresh.consents[1] as ProfileView["consents"][number],
      ],
    };
    const plan = planOnboarding(granted, {
      storage: false,
      analytics: false,
      target_nclc: null,
      exam_date: null,
    });
    expect(plan.consents).toEqual([{ purpose: "storage", granted: false }]);
  });

  it("remover a meta grava null", () => {
    const withGoal: ProfileView = { ...fresh, profile: { ...fresh.profile, target_nclc: 8 } };
    const plan = planOnboarding(withGoal, {
      storage: false,
      analytics: false,
      target_nclc: null,
      exam_date: null,
    });
    expect(plan.profilePatch).toEqual({ target_nclc: null });
  });
});
