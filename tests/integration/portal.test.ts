/**
 * TRK-08 — o caminho do portal: as mesmas funções do schema api com a SESSÃO PRÓPRIA do titular (sem
 * client_id), pela Data API, como o apps/web faz: gravar (origem manual_import), progresso, histórico,
 * detalhe, comparação, erros e exclusão com confirmação; B isolado. Stack local, dados sintéticos.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
const body = (r: { body: unknown }) => r.body as Json;

let a: TestUser;
let b: TestUser;
let saved: Json;

beforeAll(async () => {
  a = await createUser("portal-a");
  b = await createUser("portal-b");
  await rpc("set_consent", a.accessToken, {
    p_purpose: "storage",
    p_granted: true,
    p_policy_version: "0.1.0",
  });
  saved = body(
    await rpc("save_assessment", a.accessToken, {
      p_payload: fixture("save-assessment-t2-complete"),
    }),
  )["result"];
});

afterAll(async () => {
  await deleteUser(a);
  await deleteUser(b);
});

describe("portal (sessão própria)", () => {
  it("gravação pela sessão própria fica marcada como manual_import", async () => {
    const list = body(await rpc("list_assessments", a.accessToken, { p_filters: {} }));
    expect(list["items"][0]).toMatchObject({
      assessment_id: saved["assessment_id"],
      source_kind: "manual_import",
    });
  });

  it("progresso, detalhe, comparação e erros respondem como no MCP", async () => {
    const progress = await rpc("get_progress", a.accessToken, { p_filters: {} });
    expect(progress.status).toBe(200);
    expect(body(progress)["task_series"][1]["count"]).toBe(1);
    const detail = await rpc("get_assessment", a.accessToken, {
      p_assessment_id: saved["assessment_id"],
    });
    expect(body(detail)["input"]["original_text"]).toBe(
      fixture("save-assessment-t2-complete")["input"]["original_text"],
    );
    const compare = await rpc("compare_revisions", a.accessToken, {
      p_production_id: saved["production_id"],
    });
    expect(body(compare)["comparison"]).toBeNull();
    const errors = await rpc("get_error_patterns", a.accessToken, { p_filters: {} });
    expect(body(errors)["totals"]).toMatchObject({ errors: 1, style: 1 });
  });

  it("B não vê nem exclui o que é de A", async () => {
    expect(body(await rpc("list_assessments", b.accessToken, { p_filters: {} }))["items"]).toEqual(
      [],
    );
    const del = await rpc("delete_assessment", b.accessToken, {
      p_assessment_id: saved["assessment_id"],
      p_confirm: true,
    });
    expect(del.status).toBe(404);
  });

  it("exclusão exige confirmação e, confirmada, some de todas as consultas", async () => {
    const unconfirmed = await rpc("delete_production", a.accessToken, {
      p_production_id: saved["production_id"],
      p_confirm: false,
    });
    expect(unconfirmed.status).toBe(422);
    const del = await rpc("delete_production", a.accessToken, {
      p_production_id: saved["production_id"],
      p_confirm: true,
    });
    expect(body(del)).toMatchObject({ kind: "production", assessments_removed: 1 });
    expect(body(await rpc("list_assessments", a.accessToken, { p_filters: {} }))["items"]).toEqual(
      [],
    );
    expect(
      body(await rpc("get_progress", a.accessToken, { p_filters: {} }))["task_series"][1]["count"],
    ).toBe(0);
    expect(
      (await rpc("get_assessment", a.accessToken, { p_assessment_id: saved["assessment_id"] }))
        .status,
    ).toBe(404);
  });
});
