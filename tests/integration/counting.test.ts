/**
 * COR-02 — ferramenta `count_words` pelo MCP (como o ChatGPT): só leitura, mesma contagem do pacote
 * packages/assessment, partes da Tâche 3 e entrada estrita. Stack local, texto sintético.
 */
import type { Client } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { call, connect, errorCode } from "./lib/mcp.ts";
import { oauthTokens } from "./lib/oauth.ts";
import { createUser, deleteUser, type TestUser } from "./lib/stack.ts";

let user: TestUser;
let mcp: Client;

beforeAll(async () => {
  user = await createUser("count");
  mcp = await connect((await oauthTokens(user)).accessToken);
});

afterAll(async () => {
  await mcp?.close();
  await deleteUser(user);
});

const words = (n: number, stem: string) =>
  Array.from({ length: n }, (_, i) => `${stem}${i}`).join(" ");

describe("count_words", () => {
  it("é só leitura e idempotente", async () => {
    const tool = (await mcp.listTools()).tools.find((t) => t.name === "count_words");
    expect(tool?.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
  });

  it("conta pela regra da FEI e informa sinais isolados", async () => {
    const r = await call(mcp, "count_words", {
      text: "Aujourd'hui, l'école est peut-être fermée : dommage !",
    });
    expect(r.isError).toBe(false);
    expect(r.structured).toMatchObject({ total: { words: 6, isolated_signs: 2 }, items: [] });
    expect(r.text).toMatch(/^6 palavras\. Sinais isolados não contados: 2\./);
  });

  it("Tâche 3 com partes: parte 1 fora do limite mesmo com total válido", async () => {
    const p1 = words(39, "doc");
    const p2 = words(101, "avis");
    const text = `${p1}\n\n${p2}`;
    const r = await call(mcp, "count_words", {
      task_type: 3,
      text,
      part_boundaries: [
        { start: 0, end: p1.length },
        { start: p1.length + 2, end: text.length },
      ],
    });
    const items = (r.structured?.["items"] ?? []) as Array<{ code: string; status: string }>;
    expect(r.structured?.["total"]).toEqual({ words: 140, isolated_signs: 0 });
    expect(items.find((i) => i.code === "word_count_total")?.status).toBe("ok");
    expect(items.find((i) => i.code === "word_count_part_1")?.status).toBe("not_compliant");
  });

  it("recusa partes fora da Tâche 3 e campo desconhecido", async () => {
    const parts = await call(mcp, "count_words", {
      task_type: 1,
      text: "un deux trois",
      part_boundaries: [
        { start: 0, end: 2 },
        { start: 3, end: 7 },
      ],
    });
    expect(parts.isError).toBe(true);
    const extra = await call(mcp, "count_words", { text: "un deux", user_id: user.id });
    expect(extra.isError).toBe(true);
    expect(errorCode(extra) ?? "VALIDATION").toMatch(/VALIDATION/);
  });
});
