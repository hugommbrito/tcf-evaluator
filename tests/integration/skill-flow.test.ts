/**
 * COR-05 — o protocolo da seção "Registro no histórico" da Skill do Corrector, passo a passo, contra o
 * servidor real (como o modelo faria): recusa sem gravação (opt-out), opt-in com contagens e
 * conformidade vindas de `count_words`, recibo confirmado, resposta perdida resolvida por
 * `get_operation_receipt`, retentativa sem duplicar e erro de validação que explica o que corrigir.
 * Stack local, textos sintéticos. Não prova o comportamento do modelo no ChatGPT (COR-09).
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
const s = (r: { structured?: Json | undefined } | null): Json => (r?.structured ?? {}) as Json;
function fixture(name: string): Json {
  const path = fileURLToPath(
    new URL(`../../packages/schemas/fixtures/valid/${name}.json`, import.meta.url),
  );
  return structuredClone((JSON.parse(readFileSync(path, "utf8")) as { data: Json }).data);
}

let optOut: TestUser;
let optIn: TestUser;
let mcpOut: Client;
let mcpIn: Client;

/** O que a Skill manda: contar com count_words e copiar contagens e itens de extensão. */
async function payloadFromCounts(mcp: Client): Promise<Json> {
  const p = fixture("save-assessment-t1-complete");
  p["request_id"] = randomUUID();
  p["methodology_version"] = "0.0.0-test";
  const original = s(
    await call(mcp, "count_words", { task_type: 1, text: p["input"]["original_text"] }),
  );
  const corrected = s(
    await call(mcp, "count_words", { text: p["assessment"]["corrected"]["text"] }),
  );
  const improved = s(await call(mcp, "count_words", { text: p["assessment"]["improved"]["text"] }));
  p["assessment"]["word_counts"] = {
    original: original["total"]["words"],
    corrected: corrected["total"]["words"],
    improved: improved["total"]["words"],
    original_parts: null,
  };
  const others = (p["assessment"]["compliance"]["items"] as Json[]).filter(
    (i) => !String(i["code"]).startsWith("word_count"),
  );
  p["assessment"]["compliance"]["items"] = [
    ...(original["items"] as Json[]).map(({ code, status, detail }) => ({ code, status, detail })),
    ...others,
  ];
  return p;
}

beforeAll(async () => {
  optOut = await createUser("flow-out");
  optIn = await createUser("flow-in");
  mcpOut = await connect((await oauthTokens(optOut)).accessToken);
  mcpIn = await connect((await oauthTokens(optIn)).accessToken);
  await rpc("set_consent", optIn.accessToken, {
    p_purpose: "storage",
    p_granted: true,
    p_policy_version: "0.1.0",
  });
});

afterAll(async () => {
  await mcpOut?.close();
  await mcpIn?.close();
  await deleteUser(optOut);
  await deleteUser(optIn);
});

describe("protocolo de registro da Skill do Corrector (COR-05)", () => {
  it("opt-out: get_profile mostra armazenamento desligado; nada é guardado", async () => {
    const profile = s(await call(mcpOut, "get_profile"));
    const storage = (profile["consents"] as Json[]).find((c) => c["purpose"] === "storage");
    expect(storage?.["granted"]).toBe(false);
    // A Skill não chama save_assessment; se chamasse, o servidor recusaria sem gravar.
    const attempt = await call(mcpOut, "save_assessment", await payloadFromCounts(mcpOut));
    expect(errorCode(attempt)).toBe("CONSENT_REQUIRED");
    expect(attempt.text).toMatch(/NÃO confirmado como salvo/);
    expect(s(await call(mcpOut, "list_assessments", {}))["items"]).toEqual([]);
  });

  it("opt-in: contagens de count_words aceitas; recibo saved", async () => {
    const profile = s(await call(mcpIn, "get_profile"));
    expect(
      (profile["consents"] as Json[]).find((c) => c["purpose"] === "storage")?.["granted"],
    ).toBe(true);
    const payload = await payloadFromCounts(mcpIn);
    const r = await call(mcpIn, "save_assessment", payload);
    expect(s(r)).toMatchObject({ operation: "save_assessment", status: "saved" });

    // Resposta perdida: a Skill consulta o recibo antes de repetir, e repete com o mesmo request_id.
    const receipt = await call(mcpIn, "get_operation_receipt", {
      operation: "save_assessment",
      request_id: payload["request_id"],
    });
    expect(s(receipt)["status"]).toBe("already_saved");
    const retry = await call(mcpIn, "save_assessment", payload);
    expect(s(retry)["status"]).toBe("already_saved");
    expect(s(await call(mcpIn, "list_assessments", {}))["items"]).toHaveLength(1);
  });

  it("VALIDATION_ERROR explica o que corrigir; corrigido, o mesmo request_id grava", async () => {
    const payload = await payloadFromCounts(mcpIn);
    const real = payload["assessment"]["word_counts"]["original"];
    const wrong = structuredClone(payload);
    wrong["assessment"]["word_counts"]["original"] = real + 7;
    const message = await call(mcpIn, "save_assessment", wrong).then(
      (r) => (r.isError ? r.text : ""),
      (e: unknown) => String(e instanceof Error ? e.message : e),
    );
    expect(message).toMatch(new RegExp(`a recontagem dá ${real}`));
    const fixed = await call(mcpIn, "save_assessment", payload);
    expect(s(fixed)["status"]).toBe("saved");
  });
});
