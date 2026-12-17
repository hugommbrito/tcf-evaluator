/**
 * TRK-02 — `get_progress` pelo MCP (como o ChatGPT), sobre gravações reais: séries por tarefa com a
 * política de versões, série separada da EE global, lacunas e isolamento. Stack local, dados sintéticos.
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
const ids: Record<string, Json> = {};

async function save(payload: Json): Promise<Json> {
  const r = await call(mcpA, "save_assessment", payload);
  expect(r.structured?.["status"]).toBe("saved");
  return r.structured?.["result"] as Json;
}

beforeAll(async () => {
  a = await createUser("progress-a");
  b = await createUser("progress-b");
  mcpA = await connect((await oauthTokens(a)).accessToken);
  mcpB = await connect((await oauthTokens(b)).accessToken);
  await rpc("set_consent", a.accessToken, {
    p_purpose: "storage",
    p_granted: true,
    p_policy_version: "0.1.0",
  });
  // Modo completo: as duas tarefas compõem a prova completa salva abaixo (COR-07).
  ids["t1"] = await save({ ...fixture("save-assessment-t1-complete"), mode: "complete" });
  ids["t2"] = await save({ ...fixture("save-assessment-t2-complete"), mode: "complete" });
  const revision = fixture("save-assessment-t2-complete");
  revision["link"] = {
    kind: "revision",
    production_id: ids["t2"]["production_id"],
    parent_version_id: ids["t2"]["version_id"],
  };
  revision["input"]["original_text"] = `${revision["input"]["original_text"]} Merci.`;
  revision["assessment"]["word_counts"]["original"] += 1;
  revision["assessment"]["errors"] = [];
  ids["t2v2"] = await save(revision);
  const exam = await call(mcpA, "save_exam_assessment", {
    schema_version: "0.1.0",
    plugin_version: "0.1.0",
    methodology_version: "0.0.0-test",
    request_id: randomUUID(),
    session_id: null,
    items: [
      { task_type: 1, assessment_id: ids["t1"]["assessment_id"], missing_reason: null },
      { task_type: 2, assessment_id: ids["t2"]["assessment_id"], missing_reason: null },
      { task_type: 3, assessment_id: null, missing_reason: "omitted" },
    ],
    status: "partial",
    global_estimate: {
      score: null,
      range: { min: 10, max: 12 },
      cefr: null,
      nclc: null,
      nclc_range: { min: 7, max: 8 },
      nclc_kind: "global_estimate",
      limitations: [
        "Tâche 3 não realizada: estimativa global comprometida, com risco de A1 non atteint.",
      ],
    },
    compliance: { items: [], risk_a1_not_attained: "risk" },
    summary_md: "Resumo sintético da prova.",
    references: [],
    model_label: null,
  });
  expect(exam.structured?.["status"]).toBe("saved");
});

afterAll(async () => {
  await mcpA?.close();
  await mcpB?.close();
  await deleteUser(a);
  await deleteUser(b);
});

const series = (out: Json | undefined, task: number) =>
  ((out?.["task_series"] ?? []) as Json[]).find((s) => s["task_type"] === task) as Json;

describe("get_progress", () => {
  it("só leitura", async () => {
    const tool = (await mcpA.listTools()).tools.find((t) => t.name === "get_progress");
    expect(tool?.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
  });

  it("padrão: primeira avaliação de cada produção (a revisão não infla a série)", async () => {
    const r = await call(mcpA, "get_progress", {});
    expect(r.isError).toBe(false);
    expect(r.structured?.["versions"]).toBe("first");
    const t2 = series(r.structured, 2);
    expect(t2["count"]).toBe(1);
    expect(t2["points"][0]).toMatchObject({
      assessment_id: ids["t2"]?.["assessment_id"],
      version_no: 1,
      score: 12,
    });
    expect(r.text).toMatch(/EE global \(prova completa, série separada\): 1 resultado/);
  });

  it("latest e all", async () => {
    const latest = await call(mcpA, "get_progress", { task_type: 2, versions: "latest" });
    expect(series(latest.structured, 2)["points"][0]).toMatchObject({ version_no: 2 });
    const all = await call(mcpA, "get_progress", { task_type: 2, versions: "all" });
    expect(series(all.structured, 2)["count"]).toBe(2);
  });

  it("EE global em série própria, com faixa e sem ponto inventado", async () => {
    const r = await call(mcpA, "get_progress", {});
    const g = r.structured?.["global_series"] as Json;
    expect(g["count"]).toBe(1);
    expect(g["points"][0]).toMatchObject({
      score: null,
      score_range: { min: 10, max: 12 },
      indeterminate: false,
    });
    expect(series(r.structured, 3)["count"]).toBe(0);
  });

  it("entrada estrita: filtro de titular recusado", async () => {
    const r = await call(mcpA, "get_progress", { user_id: b.id }).catch(() => null);
    expect(r === null || r.isError).toBe(true);
  });

  it("meta: sem meta não presume; com meta e EE global parcial, sem distância (TRK-05)", async () => {
    const before = await call(mcpA, "get_progress", {});
    expect(before.structured?.["target"]).toMatchObject({ status: "no_target", target_nclc: null });
    const updated = await call(mcpA, "update_profile", { target_nclc: 8 });
    expect(updated.isError).toBe(false);
    const after = await call(mcpA, "get_progress", {});
    expect(after.structured?.["target"]).toMatchObject({
      status: "not_defensible",
      target_nclc: 8,
      threshold_score: 12,
      distance: null,
    });
    expect(after.text).toMatch(/sem distância defensável/);
  });

  it("B não vê nada de A", async () => {
    const r = await call(mcpB, "get_progress", {});
    const tasks = (r.structured?.["task_series"] ?? []) as Json[];
    expect(tasks).toHaveLength(3);
    expect(tasks.every((s) => s["count"] === 0)).toBe(true);
    expect((r.structured?.["global_series"] ?? {}) as Json).toMatchObject({ count: 0 });
  });
});
