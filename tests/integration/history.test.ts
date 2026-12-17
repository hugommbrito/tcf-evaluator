/**
 * BE-07 — histórico pelo MCP: listagem sem textos, paginação por cursor, filtros, detalhe idêntico ao
 * que foi salvo, limites e isolamento A/B. Stack local; fixtures sintéticos do BE-02.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Client } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { call, connect, errorCode } from "./lib/mcp.ts";
import { oauthTokens } from "./lib/oauth.ts";
import { createUser, deleteUser, rpc, type TestUser } from "./lib/stack.ts";

type Payload = Record<string, any>;

function fixture(name: string): Payload {
  const path = fileURLToPath(
    new URL(`../../packages/schemas/fixtures/valid/${name}.json`, import.meta.url),
  );
  return (JSON.parse(readFileSync(path, "utf8")) as { data: Payload }).data;
}

let a: TestUser;
let b: TestUser;
let mcpA: Client;
let mcpB: Client;
const ids: Record<string, string> = {};

beforeAll(async () => {
  a = await createUser("hist-a");
  b = await createUser("hist-b");
  mcpA = await connect((await oauthTokens(a)).accessToken);
  mcpB = await connect((await oauthTokens(b)).accessToken);
  await rpc("set_consent", a.accessToken, {
    p_purpose: "storage",
    p_granted: true,
    p_policy_version: "0.1.0",
  });
  for (const name of ["save-assessment-t2-complete", "save-assessment-t3-partial"]) {
    const r = await call(mcpA, "save_assessment", fixture(name));
    ids[name] = String(
      (r.structured?.["result"] as { assessment_id?: string } | undefined)?.assessment_id,
    );
  }
});

afterAll(async () => {
  await mcpA?.close();
  await mcpB?.close();
  await deleteUser(a);
  await deleteUser(b);
});

describe("listagem", () => {
  it("lista as duas avaliações de A, a mais recente primeiro, sem textos", async () => {
    const r = await call(mcpA, "list_assessments");
    const items = r.structured?.["items"] as Array<{ assessment_id: string; source_kind: string }>;
    expect(items.map((i) => i.assessment_id)).toEqual([
      ids["save-assessment-t3-partial"],
      ids["save-assessment-t2-complete"],
    ]);
    expect(items.every((i) => i.source_kind === "mcp")).toBe(true);
    const original = fixture("save-assessment-t2-complete")["input"]["original_text"] as string;
    expect(JSON.stringify(r.structured)).not.toContain(original.slice(0, 30));
  });

  it("pagina por cursor sem repetir nem pular", async () => {
    const first = await call(mcpA, "list_assessments", { limit: 1 });
    const cursor = first.structured?.["next_cursor"] as string;
    expect(cursor).toBeTruthy();
    expect(first.text).toContain(cursor);
    const second = await call(mcpA, "list_assessments", { limit: 1, cursor });
    expect(
      (second.structured?.["items"] as Array<{ assessment_id: string }> | undefined)?.[0]
        ?.assessment_id,
    ).toBe(ids["save-assessment-t2-complete"]);
    expect(second.structured?.["next_cursor"]).toBeNull();
  });

  it("filtra por tarefa", async () => {
    const r = await call(mcpA, "list_assessments", { task_type: 3 });
    expect((r.structured?.["items"] as unknown[] | undefined)?.length).toBe(1);
  });

  it("cursor adulterado: VALIDATION_ERROR", async () => {
    const r = await call(mcpA, "list_assessments", { cursor: "abcdef" });
    expect(errorCode(r)).toBe("VALIDATION_ERROR");
  });

  it("página acima de 50 pela Data API: 422", async () => {
    const r = await rpc("list_assessments", a.accessToken, { p_filters: { limit: 500 } });
    expect(r.status).toBe(422);
  });
});

describe("detalhe", () => {
  it("devolve exatamente a entrada e a avaliação salvas (Tâche 2 completa)", async () => {
    const saved = fixture("save-assessment-t2-complete");
    const r = await call(mcpA, "get_assessment", {
      assessment_id: ids["save-assessment-t2-complete"],
    });
    expect(r.isError).toBe(false);
    expect(r.structured?.["input"]).toEqual(saved["input"]);
    expect(r.structured?.["assessment"]).toEqual(saved["assessment"]);
    expect(r.text).toMatch(/7 seção\(ões\) e 2 erro\(s\)/);
  });

  it("Tâche 3 parcial com emoji e faixa volta igual", async () => {
    const saved = fixture("save-assessment-t3-partial");
    const r = await call(mcpA, "get_assessment", {
      assessment_id: ids["save-assessment-t3-partial"],
    });
    expect(r.structured?.["input"]).toEqual(saved["input"]);
    expect(r.structured?.["assessment"]).toEqual(saved["assessment"]);
  });
});

describe("isolamento", () => {
  it("B não vê nada na listagem", async () => {
    const r = await call(mcpB, "list_assessments");
    expect(r.structured?.["items"]).toEqual([]);
  });

  it("B não abre a avaliação de A pelo id (NOT_FOUND, sem revelar se existe)", async () => {
    const r = await call(mcpB, "get_assessment", {
      assessment_id: ids["save-assessment-t2-complete"],
    });
    expect(errorCode(r)).toBe("NOT_FOUND");
  });
});
