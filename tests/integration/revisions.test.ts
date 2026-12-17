/**
 * TRK-03 — revisões pelo MCP (como o ChatGPT): revisões concorrentes numeradas sem buraco nem duplicata,
 * versão anterior preservada, cadeia inválida recusada, comparação com diff e isolamento. Stack local.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Client } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { call, connect, errorCode } from "./lib/mcp.ts";
import { oauthTokens } from "./lib/oauth.ts";
import { createUser, deleteUser, rpc, type TestUser } from "./lib/stack.ts";

type Json = Record<string, any>;
/** Conteúdo estruturado de uma resposta (objeto vazio se ausente). */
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
let base: Json;
let other: Json;

/** Revisão do texto da Tâche 2 com `extra` palavras sintéticas a mais (contagem atualizada). */
function revision(parentVersionId: string, extra: string): Json {
  const p = fixture("save-assessment-t2-complete");
  p["link"] = {
    kind: "revision",
    production_id: base["production_id"],
    parent_version_id: parentVersionId,
  };
  p["input"]["original_text"] = `${p["input"]["original_text"]} ${extra}`;
  p["assessment"]["word_counts"]["original"] += extra.split(" ").length;
  p["assessment"]["errors"] = [];
  return p;
}

beforeAll(async () => {
  a = await createUser("rev-a");
  b = await createUser("rev-b");
  mcpA = await connect((await oauthTokens(a)).accessToken);
  mcpB = await connect((await oauthTokens(b)).accessToken);
  await rpc("set_consent", a.accessToken, {
    p_purpose: "storage",
    p_granted: true,
    p_policy_version: "0.1.0",
  });
  base = s(await call(mcpA, "save_assessment", fixture("save-assessment-t2-complete")))["result"];
  other = s(await call(mcpA, "save_assessment", fixture("save-assessment-t1-complete")))["result"];
});

afterAll(async () => {
  await mcpA?.close();
  await mcpB?.close();
  await deleteUser(a);
  await deleteUser(b);
});

describe("revisões", () => {
  it("5 revisões simultâneas da mesma versão: versões 2 a 6, sem buraco nem duplicata", async () => {
    const results = await Promise.all(
      ["Merci.", "Merci beaucoup.", "À bientôt.", "Bonne journée.", "Bisous."].map((extra) =>
        call(mcpA, "save_assessment", revision(base["version_id"], extra)),
      ),
    );
    expect(results.every((r) => s(r)["status"] === "saved")).toBe(true);
    const numbers = results.map((r) => (s(r)["result"] as Json)["version_no"]).sort();
    expect(numbers).toEqual([2, 3, 4, 5, 6]);
    expect(new Set(results.map((r) => (s(r)["result"] as Json)["production_id"]))).toEqual(
      new Set([base["production_id"]]),
    );
  });

  it("a versão 1 e a avaliação dela continuam intactas", async () => {
    const detail = await call(mcpA, "get_assessment", { assessment_id: base["assessment_id"] });
    const original = fixture("save-assessment-t2-complete")["input"]["original_text"];
    expect((s(detail)["input"] as Json)["original_text"]).toBe(original);
    expect((s(detail)["summary"] as Json)["version_no"]).toBe(1);
  });

  it("cadeia inválida: pai de outra produção é recusado e nada é criado", async () => {
    const p = revision(other["version_id"], "Merci.");
    const r = await call(mcpA, "save_assessment", p);
    expect(errorCode(r)).toBe("NOT_FOUND");
    expect(r.text).toMatch(/NÃO confirmado/);
  });
});

describe("compare_revisions", () => {
  it("padrão: primeira × última, com diff que refaz os textos", async () => {
    const r = await call(mcpA, "compare_revisions", { production_id: base["production_id"] });
    expect(r.isError).toBe(false);
    const c = s(r)["comparison"] as Json;
    expect(c["a"]["version_no"]).toBe(1);
    expect(c["b"]["version_no"]).toBe(6);
    expect((s(r)["versions"] as Json[]).length).toBe(6);
    const before = (c["diff"] as Json[])
      .filter((d) => d["op"] !== "insert")
      .map((d) => d["text"])
      .join("");
    const after = (c["diff"] as Json[])
      .filter((d) => d["op"] !== "delete")
      .map((d) => d["text"])
      .join("");
    expect(before).toBe(c["a"]["original_text"]);
    expect(after).toBe(c["b"]["original_text"]);
    expect(c["a"]["assessment"]["error_count"]).toBe(1);
    expect(c["a"]["assessment"]["style_count"]).toBe(1);
    expect(c["methodology_differs"]).toBe(false);
    expect(r.text).toMatch(/versão 1 → versão 6/);
  });

  it("versões explícitas e entrada estrita", async () => {
    const listed = s(
      await call(mcpA, "compare_revisions", { production_id: base["production_id"] }),
    );
    const versions = (listed["versions"] as Json[]).map((v) => v["version_id"]);
    const r = await call(mcpA, "compare_revisions", {
      production_id: base["production_id"],
      version_a: versions[1],
      version_b: versions[2],
    });
    expect((s(r)["comparison"] as Json)["a"]["version_no"]).toBe(2);
    const half = await call(mcpA, "compare_revisions", {
      production_id: base["production_id"],
      version_a: versions[1],
    }).catch(() => null);
    expect(half === null || half.isError).toBe(true);
  });

  it("B não compara a produção de A", async () => {
    const r = await call(mcpB, "compare_revisions", { production_id: base["production_id"] });
    expect(errorCode(r)).toBe("NOT_FOUND");
  });
});
