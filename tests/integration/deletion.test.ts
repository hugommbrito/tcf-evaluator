/**
 * BE-08 — exclusão, desconexão e exportação pelo MCP, pela Data API e pelo Auth (stack local):
 * resultado global dependente sai junto, recibo de gravação excluída some, B não exclui nada de A,
 * desconectar o aplicativo corta a renovação do token, exclusão da conta só pela sessão própria.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Client } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { call, connect, errorCode } from "./lib/mcp.ts";
import { type OAuthTokens, oauthTokens, refresh } from "./lib/oauth.ts";
import { createUser, deleteUser, rest, rpc, stack, type TestUser } from "./lib/stack.ts";

type Payload = Record<string, any>;

function fixture(name: string): Payload {
  const path = fileURLToPath(
    new URL(`../../packages/schemas/fixtures/valid/${name}.json`, import.meta.url),
  );
  return (JSON.parse(readFileSync(path, "utf8")) as { data: Payload }).data;
}

let a: TestUser;
let b: TestUser;
let tokensA: OAuthTokens;
let mcpA: Client;
let mcpB: Client;
const saved: Record<string, any> = {};

beforeAll(async () => {
  a = await createUser("del-a");
  b = await createUser("del-b");
  tokensA = await oauthTokens(a);
  mcpA = await connect(tokensA.accessToken);
  mcpB = await connect((await oauthTokens(b)).accessToken);
  await rpc("set_consent", a.accessToken, {
    p_purpose: "storage",
    p_granted: true,
    p_policy_version: "0.1.0",
  });
  for (const name of ["save-assessment-t2-complete", "save-assessment-t3-partial"]) {
    // Modo completo: só avaliações de prova entram num resultado global (COR-07).
    saved[name] = (
      await call(mcpA, "save_assessment", { ...fixture(name), mode: "complete" })
    ).structured?.["result"];
  }
  const exam = structuredClone(fixture("save-exam-assessment-indeterminate"));
  exam["items"] = [
    { task_type: 1, assessment_id: null, missing_reason: "not_submitted" },
    {
      task_type: 2,
      assessment_id: saved["save-assessment-t2-complete"].assessment_id,
      missing_reason: null,
    },
    {
      task_type: 3,
      assessment_id: saved["save-assessment-t3-partial"].assessment_id,
      missing_reason: null,
    },
  ];
  saved["exam"] = (await call(mcpA, "save_exam_assessment", exam)).structured?.["result"];
});

afterAll(async () => {
  await mcpA?.close();
  await mcpB?.close();
  await deleteUser(a).catch(() => undefined);
  await deleteUser(b);
});

describe("exclusão pelo MCP", () => {
  it("ferramentas de exclusão são marcadas como destrutivas", async () => {
    const { tools } = await mcpA.listTools();
    for (const name of ["delete_assessment", "delete_production"]) {
      expect(tools.find((t) => t.name === name)?.annotations?.destructiveHint, name).toBe(true);
    }
  });

  it("sem confirm: true, nada é excluído", async () => {
    const r = await call(mcpA, "delete_assessment", {
      assessment_id: saved["save-assessment-t2-complete"].assessment_id,
      confirm: false,
    }).catch(() => null);
    expect(r === null || r.isError).toBe(true);
    const list = await call(mcpA, "list_assessments");
    expect((list.structured?.["items"] as unknown[] | undefined)?.length).toBe(2);
  });

  it("B não exclui a avaliação de A", async () => {
    const r = await call(mcpB, "delete_assessment", {
      assessment_id: saved["save-assessment-t2-complete"].assessment_id,
      confirm: true,
    });
    expect(errorCode(r)).toBe("NOT_FOUND");
  });

  it("excluir a avaliação da Tâche 2 exclui o resultado global que a usava", async () => {
    const r = await call(mcpA, "delete_assessment", {
      assessment_id: saved["save-assessment-t2-complete"].assessment_id,
      confirm: true,
    });
    expect(r.structured).toMatchObject({
      kind: "assessment",
      exam_assessments_removed: [saved["exam"].exam_assessment_id],
    });
    expect(r.text).toMatch(/resultado\(s\) global/);
  });

  it("o recibo da gravação excluída some: repetir a gravação salva de novo, sem falso already_saved", async () => {
    const receipt = await call(mcpA, "get_operation_receipt", {
      operation: "save_assessment",
      request_id: fixture("save-assessment-t2-complete")["request_id"],
    });
    expect(errorCode(receipt)).toBe("NOT_FOUND");
    const again = await call(mcpA, "save_assessment", fixture("save-assessment-t2-complete"));
    expect(again.structured).toMatchObject({ status: "saved" });
  });

  it("excluir a produção da Tâche 3 remove versões e avaliações", async () => {
    const r = await call(mcpA, "delete_production", {
      production_id: saved["save-assessment-t3-partial"].production_id,
      confirm: true,
    });
    expect(r.structured).toMatchObject({ kind: "production", assessments_removed: 1 });
    const list = await call(mcpA, "list_assessments", { task_type: 3 });
    expect(list.structured?.["items"]).toEqual([]);
  });
});

describe("exportação e aplicativos conectados", () => {
  it("exportação pela sessão própria traz o que existe", async () => {
    const r = await rpc("export_my_data", a.accessToken);
    expect(r.status).toBe(200);
    const body = r.body as { format: string; assessments: unknown[]; consent_history: unknown[] };
    expect(body.format).toBe("tcf-canada-writing-coach-export");
    expect(body.assessments).toHaveLength(1);
    expect(body.consent_history).toHaveLength(1);
  });

  it("desconectar o aplicativo corta a renovação do token dele", async () => {
    const { apiUrl, publishableKey } = stack();
    const headers = { apikey: publishableKey, authorization: `Bearer ${a.accessToken}` };
    const grants = (await (
      await fetch(`${apiUrl}/auth/v1/user/oauth/grants`, { headers })
    ).json()) as Array<{
      client: { id: string };
    }>;
    expect(grants.some((g) => g.client.id === tokensA.clientId)).toBe(true);
    const revoked = await fetch(
      `${apiUrl}/auth/v1/user/oauth/grants?client_id=${tokensA.clientId}`,
      {
        method: "DELETE",
        headers,
      },
    );
    expect(revoked.ok).toBe(true);
    expect((await refresh(tokensA)).ok).toBe(false);
  });
});

describe("exclusão da conta", () => {
  it("pelo token do ChatGPT é proibida (ADR-19)", async () => {
    const tokens = await oauthTokens(a);
    const r = await rpc("delete_account", tokens.accessToken, {
      p_confirmation: "EXCLUIR MINHA CONTA",
    });
    expect(r.status).toBe(403);
  });

  it("confirmação errada é recusada", async () => {
    const r = await rpc("delete_account", a.accessToken, { p_confirmation: "sim" });
    expect(r.status).toBe(422);
  });

  it("pela sessão própria, com o texto exato: conta e dados apagados, B intacto", async () => {
    const tokens = await oauthTokens(a);
    const r = await rpc("delete_account", a.accessToken, { p_confirmation: "EXCLUIR MINHA CONTA" });
    expect(r.status).toBe(200);
    expect((await refresh(tokens)).ok).toBe(false);
    const { apiUrl, serviceRoleKey } = stack();
    const user = await fetch(`${apiUrl}/auth/v1/admin/users/${a.id}`, {
      headers: { apikey: serviceRoleKey, authorization: `Bearer ${serviceRoleKey}` },
    });
    expect(user.status).toBe(404);
    // Token de acesso ainda não expirado não grava nada: sem consentimento, sem perfil.
    const mcp = await connect(tokens.accessToken);
    const save = await call(mcp, "save_assessment", fixture("save-assessment-t3-partial"));
    await mcp.close();
    expect(errorCode(save)).toBe("CONSENT_REQUIRED");
    const other = await rest("/rest/v1/rpc/get_profile", b.accessToken, { body: {} });
    expect(other.status).toBe(200);
  });
});
