/**
 * BE-05 — OAuth 2.1 (como o ChatGPT faz), audiência do MCP (ADR-14), perfil e consentimentos pelo MCP e
 * pela Data API, com isolamento A/B e as regras do token (ADR-19). Stack local.
 */
import type { Client } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { call, connect, errorCode, rejection } from "./lib/mcp.ts";
import {
  claims,
  decide,
  discover,
  exchangeCode,
  mcpUrl,
  type OAuthTokens,
  oauthTokens,
  pkce,
  refresh,
  registerClient,
  startAuthorization,
} from "./lib/oauth.ts";
import { createUser, deleteUser, rpc, type TestUser } from "./lib/stack.ts";

let a: TestUser;
let b: TestUser;
let tokensA: OAuthTokens;
let tokensB: OAuthTokens;
let mcpA: Client;
let mcpB: Client;

beforeAll(async () => {
  a = await createUser("id-a");
  b = await createUser("id-b");
  tokensA = await oauthTokens(a);
  tokensB = await oauthTokens(b);
  mcpA = await connect(tokensA.accessToken);
  mcpB = await connect(tokensB.accessToken);
});

afterAll(async () => {
  await mcpA?.close();
  await mcpB?.close();
  await deleteUser(a);
  await deleteUser(b);
});

describe("OAuth 2.1", () => {
  it("descoberta anuncia PKCE S256 e registro dinâmico", async () => {
    const meta = await discover();
    expect(meta.code_challenge_methods_supported).toContain("S256");
    expect(meta.registration_endpoint).toBeTruthy();
  });

  it("token do cliente OAuth tem client_id e a audiência do MCP (ADR-14)", () => {
    const c = claims(tokensA.accessToken);
    expect(c["client_id"]).toBe(tokensA.clientId);
    expect(c["aud"]).toContain(mcpUrl());
    expect(c["sub"]).toBe(a.id);
  });

  it("sessão comum (portal) não tem a audiência do MCP", () => {
    expect([claims(a.accessToken)["aud"]].flat()).not.toContain(mcpUrl());
  });

  it("verificador PKCE errado e código reutilizado são recusados", async () => {
    const meta = await discover();
    const clientId = await registerClient(meta);
    const { verifier, challenge } = pkce();
    const code =
      (
        await decide(a, await startAuthorization(meta, clientId, challenge), "approve")
      ).searchParams.get("code") ?? "";
    expect((await exchangeCode(meta, clientId, code, pkce().verifier)).ok).toBe(false);
    const fresh = pkce();
    const code2 =
      (
        await decide(a, await startAuthorization(meta, clientId, fresh.challenge), "approve")
      ).searchParams.get("code") ?? "";
    expect((await exchangeCode(meta, clientId, code2, fresh.verifier)).ok).toBe(true);
    expect((await exchangeCode(meta, clientId, code2, fresh.verifier)).ok).toBe(false);
    expect(verifier).not.toBe(fresh.verifier);
  });

  it("negar o consentimento devolve access_denied ao cliente", async () => {
    const meta = await discover();
    const clientId = await registerClient(meta);
    const redirect = await decide(
      a,
      await startAuthorization(meta, clientId, pkce().challenge),
      "deny",
    );
    expect(redirect.searchParams.get("error")).toBe("access_denied");
    expect(redirect.searchParams.get("code")).toBeNull();
  });

  it("refresh emite token novo, ainda com a audiência do MCP", async () => {
    const response = await refresh(tokensA);
    expect(response.ok).toBe(true);
    const body = (await response.json()) as { access_token: string };
    expect(body.access_token).not.toBe(tokensA.accessToken);
    expect(claims(body.access_token)["aud"]).toContain(mcpUrl());
  });
});

describe("autenticação do MCP", () => {
  it("sem token: recusado", async () => {
    expect(await rejection(null)).not.toBeNull();
  });

  it("sessão comum do portal: recusada pela audiência (ADR-14)", async () => {
    expect(await rejection(a.accessToken)).toBe("INVALID_JWT");
  });

  it("Origin estranha: 403", async () => {
    const response = await fetch(mcpUrl(), {
      method: "POST",
      headers: {
        origin: "https://site-estranho.example",
        authorization: `Bearer ${tokensA.accessToken}`,
        "content-type": "application/json",
      },
      body: "{}",
    });
    expect(response.status).toBe(403);
  });

  it("corpo acima do limite: 413", async () => {
    const response = await fetch(mcpUrl(), {
      method: "POST",
      headers: {
        authorization: `Bearer ${tokensA.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ padding: "x".repeat(300_000) }),
    });
    expect(response.status).toBe(413);
  });

  it("lista as ferramentas com anotações e entradas estritas", async () => {
    const { tools } = await mcpA.listTools();
    const byName = new Map(tools.map((t) => [t.name, t]));
    expect([...byName.keys()].sort()).toEqual(["get_profile", "revoke_consent", "update_profile"]);
    expect(byName.get("get_profile")?.annotations?.readOnlyHint).toBe(true);
    expect(byName.get("update_profile")?.annotations?.readOnlyHint).toBe(false);
    for (const tool of tools) {
      expect(tool.inputSchema["additionalProperties"], tool.name).toBe(false);
      expect(JSON.stringify(tool.inputSchema), tool.name).not.toMatch(/user_id/);
    }
  });
});

describe("perfil e consentimentos", () => {
  it("perfil novo pelo MCP: sem meta, nada consentido", async () => {
    const r = await call(mcpA, "get_profile");
    expect(r.isError).toBe(false);
    expect(r.structured?.["profile"]).toMatchObject({ target_nclc: null, exam_date: null });
    expect(r.text).toMatch(/armazenamento: não autorizado/);
  });

  it("update_profile grava a meta de A e não afeta B", async () => {
    const r = await call(mcpA, "update_profile", { target_nclc: 8, exam_date: "2027-03-15" });
    expect(r.structured?.["profile"]).toMatchObject({ target_nclc: 8, exam_date: "2027-03-15" });
    const other = await call(mcpB, "get_profile");
    expect(other.structured?.["profile"]).toMatchObject({ target_nclc: null });
  });

  it("update_profile recusa titular injetado (entrada estrita)", async () => {
    const r = await call(mcpA, "update_profile", { target_nclc: 7, user_id: b.id }).catch(
      () => null,
    );
    expect(r === null || r.isError).toBe(true);
    const after = await call(mcpB, "get_profile");
    expect(after.structured?.["profile"]).toMatchObject({ target_nclc: null });
  });

  it("conceder pela Data API com a sessão própria funciona", async () => {
    const r = await rpc("set_consent", a.accessToken, {
      p_purpose: "storage",
      p_granted: true,
      p_policy_version: "0.1.0",
    });
    expect(r.status).toBe(200);
    expect((r.body as { granted: boolean }).granted).toBe(true);
  });

  it("conceder pela Data API com o token do ChatGPT é proibido (ADR-19)", async () => {
    const r = await rpc("set_consent", tokensA.accessToken, {
      p_purpose: "analytics",
      p_granted: true,
      p_policy_version: "0.1.0",
    });
    expect(r.status).toBe(403);
    expect((r.body as { message: string }).message).toBe("FORBIDDEN");
  });

  it("revoke_consent pelo MCP revoga o armazenamento", async () => {
    const r = await call(mcpA, "revoke_consent", { purpose: "storage" });
    expect(r.structured).toMatchObject({ purpose: "storage", granted: false });
    const profile = await call(mcpA, "get_profile");
    expect(profile.text).toMatch(/armazenamento: não autorizado/);
  });

  it("revoke_consent não aceita conceder", async () => {
    const r = await call(mcpA, "revoke_consent", { purpose: "storage", granted: true }).catch(
      () => null,
    );
    expect(r === null || r.isError).toBe(true);
  });

  it("B não lê o perfil de A pela Data API", async () => {
    const r = await rpc("get_profile", b.accessToken);
    expect(r.status).toBe(200);
    expect((r.body as { profile: { target_nclc: unknown } }).profile.target_nclc).toBeNull();
  });

  it("sem token, a função do perfil não responde dados", async () => {
    const r = await rpc("get_profile", null);
    expect([401, 403]).toContain(r.status);
  });

  it("erros do MCP seguem o contrato (código estável)", async () => {
    const r = await call(mcpA, "update_profile", { target_nclc: 8 });
    expect(r.isError).toBe(false);
    expect(errorCode(r)).toBeNull();
  });
});
