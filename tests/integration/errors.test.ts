/**
 * TRK-04 — `get_error_patterns` pelo MCP sobre gravações reais: erro × estilo, taxa por 100 palavras
 * com denominador, política de versões, sem dados e isolamento. Stack local, dados sintéticos.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Client } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { call, connect } from "./lib/mcp.ts";
import { oauthTokens } from "./lib/oauth.ts";
import { createUser, deleteUser, rpc, type TestUser } from "./lib/stack.ts";

type Json = Record<string, any>;
const s = (r: { structured?: Json | undefined } | null): Json => (r?.structured ?? {}) as Json;
function fixture(name: string): Json {
  const path = fileURLToPath(
    new URL(`../../packages/schemas/fixtures/valid/${name}.json`, import.meta.url),
  );
  return {
    ...structuredClone((JSON.parse(readFileSync(path, "utf8")) as { data: Json }).data),
    request_id: randomUUID(),
  };
}

let a: TestUser;
let b: TestUser;
let mcpA: Client;
let mcpB: Client;

beforeAll(async () => {
  a = await createUser("errors-a");
  b = await createUser("errors-b");
  mcpA = await connect((await oauthTokens(a)).accessToken);
  mcpB = await connect((await oauthTokens(b)).accessToken);
  await rpc("set_consent", a.accessToken, {
    p_purpose: "storage",
    p_granted: true,
    p_policy_version: "0.1.0",
  });
  await call(mcpA, "save_assessment", fixture("save-assessment-t1-complete"));
  const t2 = s(await call(mcpA, "save_assessment", fixture("save-assessment-t2-complete")))[
    "result"
  ];
  const reevaluation = fixture("save-assessment-t2-complete");
  reevaluation["link"] = { kind: "reevaluation", version_id: t2["version_id"] };
  await call(mcpA, "save_assessment", reevaluation);
});

afterAll(async () => {
  await mcpA?.close();
  await mcpB?.close();
  await deleteUser(a);
  await deleteUser(b);
});

describe("get_error_patterns", () => {
  it("padrão first: reavaliação não duplica; estilo separado; taxa com denominador", async () => {
    const r = await call(mcpA, "get_error_patterns", {});
    expect(r.isError).toBe(false);
    const out = s(r);
    expect(out["assessments"]).toBe(2);
    expect(out["words"]).toBe(84 + 138);
    expect(out["totals"]).toEqual({ errors: 2, style: 2, per_100_words: 0.9 });
    const cat = (code: string) =>
      (out["categories"] as Json[]).find((c) => c["category_code"] === code);
    expect(cat("verb_tense_mood")).toMatchObject({ errors: 1, style: 0, as_secondary: 0 });
    expect(cat("spelling")).toMatchObject({ errors: 0, as_secondary: 1 });
    expect(cat("lexicon")).toMatchObject({ errors: 0, style: 1 });
    expect(r.text).toMatch(/sugestões de estilo, que não contam como erro: 2/);
  });

  it("all inclui a reavaliação", async () => {
    const out = s(await call(mcpA, "get_error_patterns", { versions: "all" }));
    expect(out["assessments"]).toBe(3);
    expect(out["totals"]["errors"]).toBe(3);
  });

  it("entrada estrita", async () => {
    const r = await call(mcpA, "get_error_patterns", { category: "tone" }).catch(() => null);
    expect(r === null || r.isError).toBe(true);
  });

  it("B: sem dados, amostra zero e sem taxa; nada de A", async () => {
    const r = await call(mcpB, "get_error_patterns", {});
    expect(s(r)).toMatchObject({
      assessments: 0,
      words: 0,
      totals: { errors: 0, style: 0, per_100_words: null },
    });
    expect(r.text).toMatch(/ainda não há padrões de erro/);
  });
});
