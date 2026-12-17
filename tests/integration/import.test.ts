/**
 * TRK-09 — importação manual pelo caminho do portal (sessão própria, Data API), com a validação do
 * apps/web antes de gravar: origem manual_import, reimportação idempotente, conflito de conteúdo,
 * consentimento exigido e campos de titular recusados. Stack local, dados sintéticos.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseImportFile } from "../../apps/web/src/import.ts";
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
const record = fixture("save-assessment-t1-complete");

beforeAll(async () => {
  a = await createUser("import-a");
});
afterAll(async () => {
  await deleteUser(a);
});

describe("importação (TRK-09)", () => {
  it("sem consentimento de armazenamento: nada é importado", async () => {
    const parsed = parseImportFile(JSON.stringify(record));
    expect(parsed.ok).toBe(true);
    const r = await rpc("save_assessment", a.accessToken, { p_payload: record });
    expect(body(r)["message"]).toBe("CONSENT_REQUIRED");
  });

  it("importa marcado como manual_import; reimportar não duplica", async () => {
    await rpc("set_consent", a.accessToken, {
      p_purpose: "storage",
      p_granted: true,
      p_policy_version: "0.1.0",
    });
    const first = await rpc("save_assessment", a.accessToken, { p_payload: record });
    expect(body(first)["status"]).toBe("saved");
    const again = await rpc("save_assessment", a.accessToken, { p_payload: record });
    expect(body(again)["status"]).toBe("already_saved");
    expect(body(again)["result"]).toEqual(body(first)["result"]);
    const list = body(await rpc("list_assessments", a.accessToken, { p_filters: {} }));
    expect(list["items"]).toHaveLength(1);
    expect(list["items"][0]["source_kind"]).toBe("manual_import");
  });

  it("mesmo request_id com outro conteúdo: conflito, nada sobrescrito", async () => {
    const changed = {
      ...structuredClone(record),
      assessment: { ...record["assessment"], model_label: "outro" },
    };
    const r = await rpc("save_assessment", a.accessToken, { p_payload: changed });
    expect(body(r)["message"]).toBe("IDEMPOTENCY_CONFLICT");
  });

  it("arquivo com titular injetado é barrado antes de gravar", () => {
    const parsed = parseImportFile(
      JSON.stringify({ ...record, request_id: randomUUID(), user_id: a.id }),
    );
    expect(parsed.ok).toBe(false);
  });
});
