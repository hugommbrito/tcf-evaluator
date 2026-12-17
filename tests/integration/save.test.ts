/**
 * BE-06 — gravação confiável pelo MCP (como o ChatGPT) e pela Data API: consentimento na transação,
 * idempotência, corridas concorrentes, resposta perdida, revisão, resultado global, isolamento A/B e
 * chamada direta que contorna a validação do MCP. Fixtures sintéticos do BE-02. Stack local.
 */

import { randomUUID } from "node:crypto";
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
  return structuredClone((JSON.parse(readFileSync(path, "utf8")) as { data: Payload }).data);
}

function withRequest(payload: Payload, requestId = randomUUID()): Payload {
  return { ...structuredClone(payload), request_id: requestId };
}

let a: TestUser;
let b: TestUser;
let mcpA: Client;
let mcpB: Client;
const saved: Record<string, any> = {};

beforeAll(async () => {
  a = await createUser("save-a");
  b = await createUser("save-b");
  mcpA = await connect((await oauthTokens(a)).accessToken);
  mcpB = await connect((await oauthTokens(b)).accessToken);
});

afterAll(async () => {
  await mcpA?.close();
  await mcpB?.close();
  await deleteUser(a);
  await deleteUser(b);
});

describe("consentimento", () => {
  it("sem consentimento: CONSENT_REQUIRED, aviso de NÃO salvo e registro recuperável", async () => {
    const payload = fixture("save-assessment-t2-complete");
    const r = await call(mcpA, "save_assessment", payload);
    expect(r.isError).toBe(true);
    expect(errorCode(r)).toBe("CONSENT_REQUIRED");
    expect(r.text).toMatch(/NÃO confirmado como salvo/);
    expect(r.text).toMatch(/127\.0\.0\.1:5173/);
    expect(r.text).toContain(payload["request_id"]);
    const receipt = await call(mcpA, "get_operation_receipt", {
      operation: "save_assessment",
      request_id: payload["request_id"],
    });
    expect(errorCode(receipt)).toBe("NOT_FOUND");
  });

  it("A concede pela sessão própria", async () => {
    const r = await rpc("set_consent", a.accessToken, {
      p_purpose: "storage",
      p_granted: true,
      p_policy_version: "0.1.0",
    });
    expect(r.status).toBe(200);
  });
});

describe("gravação idempotente", () => {
  it("salva a Tâche 2 completa: saved", async () => {
    const r = await call(mcpA, "save_assessment", fixture("save-assessment-t2-complete"));
    expect(r.isError).toBe(false);
    expect(r.structured).toMatchObject({ operation: "save_assessment", status: "saved" });
    expect(r.text).toMatch(/^Salvo/);
    saved["t2"] = r.structured?.["result"];
  });

  it("repetir o mesmo payload devolve o mesmo recibo (already_saved)", async () => {
    const r = await call(mcpA, "save_assessment", fixture("save-assessment-t2-complete"));
    expect(r.structured).toMatchObject({ status: "already_saved", result: saved["t2"] });
  });

  it("mesmo request_id com outro conteúdo: IDEMPOTENCY_CONFLICT", async () => {
    const payload = fixture("save-assessment-t2-complete");
    payload["assessment"]["estimate"]["score"] = 13;
    const r = await call(mcpA, "save_assessment", payload);
    expect(errorCode(r)).toBe("IDEMPOTENCY_CONFLICT");
    expect(r.text).toMatch(/NÃO confirmado/);
  });

  it("6 chamadas simultâneas iguais: 1 saved, 5 already_saved, um só registro", async () => {
    const payload = withRequest(fixture("save-assessment-t2-complete"));
    const clients = await Promise.all(
      Array.from({ length: 6 }, async () => connect((await oauthTokens(a)).accessToken)),
    );
    const results = await Promise.all(clients.map((c) => call(c, "save_assessment", payload)));
    await Promise.all(clients.map((c) => c.close()));
    const statuses = results.map((r) => r.structured?.["status"]).sort();
    expect(statuses).toEqual([
      "already_saved",
      "already_saved",
      "already_saved",
      "already_saved",
      "already_saved",
      "saved",
    ]);
    const ids = new Set(
      results.map(
        (r) => (r.structured?.["result"] as { assessment_id?: string } | undefined)?.assessment_id,
      ),
    );
    expect(ids.size).toBe(1);
  });

  it("corrida com 5 conteúdos diferentes no mesmo request_id: 1 vence, 4 em conflito", async () => {
    const requestId = randomUUID();
    const results = await Promise.all(
      [1, 2, 3, 4, 5].map((n) => {
        const payload = withRequest(fixture("save-assessment-t2-complete"), requestId);
        // Conteúdo diferente sem quebrar a coerência nota × CECRL × NCLC (COR-03).
        payload["assessment"]["model_label"] = `modelo-sintetico-${n}`;
        return call(mcpA, "save_assessment", payload);
      }),
    );
    expect(results.filter((r) => r.structured?.["status"] === "saved")).toHaveLength(1);
    expect(results.filter((r) => errorCode(r) === "IDEMPOTENCY_CONFLICT")).toHaveLength(4);
  });

  it("resposta perdida: o recibo confirma, e a retentativa não duplica", async () => {
    const payload = withRequest(fixture("save-assessment-t2-complete"));
    await call(mcpA, "save_assessment", payload); // resposta descartada
    const receipt = await call(mcpA, "get_operation_receipt", {
      operation: "save_assessment",
      request_id: payload["request_id"],
    });
    expect(receipt.structured).toMatchObject({ status: "already_saved" });
    const retry = await call(mcpA, "save_assessment", payload);
    expect(retry.structured).toMatchObject({
      status: "already_saved",
      result: receipt.structured?.["result"],
    });
  });

  it("Tâche 3 parcial com emoji ancorado em UTF-16", async () => {
    const r = await call(mcpA, "save_assessment", fixture("save-assessment-t3-partial"));
    expect(r.structured).toMatchObject({ status: "saved" });
    saved["t3"] = r.structured?.["result"];
  });

  it("revisão vira a versão 2 da mesma produção", async () => {
    const payload = withRequest(fixture("save-assessment-t2-complete"));
    payload["link"] = {
      kind: "revision",
      production_id: saved["t2"].production_id,
      parent_version_id: saved["t2"].version_id,
    };
    payload["input"]["original_text"] = `${payload["input"]["original_text"]} Merci.`;
    // Uma palavra a mais: a contagem é conferida pela recontagem (COR-04).
    payload["assessment"]["word_counts"]["original"] += 1;
    payload["assessment"]["errors"] = [];
    const r = await call(mcpA, "save_assessment", payload);
    expect(r.structured?.["result"]).toMatchObject({
      production_id: saved["t2"].production_id,
      version_no: 2,
    });
  });

  it("entrada fora do contrato é barrada antes do banco (avaliação completa sem seção)", async () => {
    const payload = withRequest(fixture("save-assessment-t2-complete"));
    payload["assessment"]["sections"] = payload["assessment"]["sections"].slice(0, 6);
    const r = await call(mcpA, "save_assessment", payload).catch(() => null);
    expect(r === null || r.isError).toBe(true);
    const receipt = await call(mcpA, "get_operation_receipt", {
      operation: "save_assessment",
      request_id: payload["request_id"],
    });
    expect(errorCode(receipt)).toBe("NOT_FOUND");
  });

  it("chamada direta à Data API com trecho desancorado: 422, nada salvo", async () => {
    const payload = withRequest(fixture("save-assessment-t2-complete"));
    payload["assessment"]["errors"][0]["span"] = { start: 0, end: 9 };
    const r = await rpc("save_assessment", a.accessToken, { p_payload: payload });
    expect(r.status).toBe(422);
    expect((r.body as { message: string }).message).toBe("VALIDATION_ERROR");
    const receipt = await rpc("get_operation_receipt", a.accessToken, {
      p_operation: "save_assessment",
      p_request_id: payload["request_id"],
    });
    expect(receipt.status).toBe(404);
  });

  it("estimativa incoerente (nota 12 com B1) é barrada pelo contrato do MCP (COR-03)", async () => {
    const payload = withRequest(fixture("save-assessment-t2-complete"));
    payload["assessment"]["estimate"]["cefr"] = "B1";
    const r = await call(mcpA, "save_assessment", payload).catch(() => null);
    expect(r === null || r.isError).toBe(true);
  });

  it("chamada direta à Data API com NCLC incoerente: 422 com a explicação, nada salvo (COR-03)", async () => {
    const payload = withRequest(fixture("save-assessment-t2-complete"));
    payload["assessment"]["estimate"]["nclc"] = 7;
    const r = await rpc("save_assessment", a.accessToken, { p_payload: payload });
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ message: "VALIDATION_ERROR" });
    expect((r.body as { details: string }).details).toMatch(/tabela do IRCC: 8/);
    const receipt = await rpc("get_operation_receipt", a.accessToken, {
      p_operation: "save_assessment",
      p_request_id: payload["request_id"],
    });
    expect(receipt.status).toBe(404);
  });
});

describe("resultado global", () => {
  function examPayload(t2: string, t3: string): Payload {
    const payload = withRequest(fixture("save-exam-assessment-indeterminate"));
    payload["items"] = [
      { task_type: 1, assessment_id: null, missing_reason: "not_submitted" },
      { task_type: 2, assessment_id: t2, missing_reason: null },
      { task_type: 3, assessment_id: t3, missing_reason: null },
    ];
    return payload;
  }

  /** Tarefas avaliadas no modo completo (prova), as únicas que o resultado global aceita (COR-07). */
  async function completeMode(name: string): Promise<Record<string, string>> {
    const p = withRequest(fixture(name));
    p["mode"] = "complete";
    return (await call(mcpA, "save_assessment", p)).structured?.["result"] as Record<
      string,
      string
    >;
  }

  it("salva as tarefas de A e a ausência da Tâche 1; repetir não duplica", async () => {
    saved["ct2"] = await completeMode("save-assessment-t2-complete");
    saved["ct3"] = await completeMode("save-assessment-t3-partial");
    const payload = examPayload(saved["ct2"].assessment_id, saved["ct3"].assessment_id);
    const first = await call(mcpA, "save_exam_assessment", payload);
    expect(first.structured).toMatchObject({ operation: "save_exam_assessment", status: "saved" });
    const again = await call(mcpA, "save_exam_assessment", payload);
    expect(again.structured).toMatchObject({
      status: "already_saved",
      result: first.structured?.["result"],
    });
  });

  it("avaliação na linha da tarefa errada é recusada", async () => {
    const r = await call(
      mcpA,
      "save_exam_assessment",
      examPayload(saved["ct3"].assessment_id, saved["ct2"].assessment_id),
    );
    expect(errorCode(r)).toBe("VALIDATION_ERROR");
  });

  it("exercícios avulsos (modo individual) não viram prova completa (COR-07)", async () => {
    const r = await call(
      mcpA,
      "save_exam_assessment",
      examPayload(saved["t2"].assessment_id, saved["t3"].assessment_id),
    );
    expect(errorCode(r)).toBe("VALIDATION_ERROR");
    expect(r.text).toMatch(/modo completo/);
  });

  it("tarefa ainda não enviada exige resultado indeterminado; omitida exige o risco (COR-07)", async () => {
    const partial = examPayload(saved["ct2"].assessment_id, saved["ct3"].assessment_id);
    partial["status"] = "partial";
    partial["global_estimate"] = {
      ...partial["global_estimate"],
      range: { min: 9, max: 11 },
      nclc_range: { min: 6, max: 7 },
    };
    const r1 = await call(mcpA, "save_exam_assessment", partial).catch((e: unknown) => ({
      isError: true,
      text: String(e),
    }));
    expect(r1.isError).toBe(true);
    const omitted = examPayload(saved["ct2"].assessment_id, saved["ct3"].assessment_id);
    omitted["items"][0] = { task_type: 1, assessment_id: null, missing_reason: "omitted" };
    omitted["status"] = "partial";
    const r2 = await rpc("save_exam_assessment", a.accessToken, { p_payload: omitted });
    expect(r2.status).toBe(422);
    expect((r2.body as { details: string }).details).toMatch(/omitted/);
  });
});

describe("isolamento", () => {
  it("B não cita avaliações de A no resultado global", async () => {
    await rpc("set_consent", b.accessToken, {
      p_purpose: "storage",
      p_granted: true,
      p_policy_version: "0.1.0",
    });
    const payload = withRequest(fixture("save-exam-assessment-indeterminate"));
    payload["items"][1] = {
      task_type: 2,
      assessment_id: saved["t2"].assessment_id,
      missing_reason: null,
    };
    payload["items"][0] = { task_type: 1, assessment_id: null, missing_reason: "omitted" };
    // Tarefa omitida exige o risco sinalizado (COR-07); o que se testa aqui é o isolamento.
    payload["compliance"]["risk_a1_not_attained"] = "risk";
    const r = await call(mcpB, "save_exam_assessment", payload);
    expect(errorCode(r)).toBe("NOT_FOUND");
  });

  it("B não revisa a produção de A", async () => {
    const payload = withRequest(fixture("save-assessment-t2-complete"));
    payload["link"] = {
      kind: "revision",
      production_id: saved["t2"].production_id,
      parent_version_id: saved["t2"].version_id,
    };
    expect(errorCode(await call(mcpB, "save_assessment", payload))).toBe("NOT_FOUND");
  });

  it("B não lê o recibo de A", async () => {
    const r = await call(mcpB, "get_operation_receipt", {
      operation: "save_assessment",
      request_id: fixture("save-assessment-t2-complete")["request_id"],
    });
    expect(errorCode(r)).toBe("NOT_FOUND");
  });
});

describe("revogação", () => {
  it("revogar pelo MCP bloqueia a próxima gravação", async () => {
    await call(mcpA, "revoke_consent", { purpose: "storage" });
    const r = await call(
      mcpA,
      "save_assessment",
      withRequest(fixture("save-assessment-t2-complete")),
    );
    expect(errorCode(r)).toBe("CONSENT_REQUIRED");
  });
});
