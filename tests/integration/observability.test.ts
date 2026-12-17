/**
 * BE-10 — correlação: toda resposta do MCP traz `x-correlation-id` (gerado pelo servidor), e todo erro
 * devolvido traz o mesmo identificador para suporte, sem conteúdo do usuário. Stack local.
 */
import type { Client } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { call, connect } from "./lib/mcp.ts";
import { mcpUrl, oauthTokens } from "./lib/oauth.ts";
import { createUser, deleteUser, type TestUser } from "./lib/stack.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

let a: TestUser;
let token: string;
let mcp: Client;

beforeAll(async () => {
  a = await createUser("obs-a");
  token = (await oauthTokens(a)).accessToken;
  mcp = await connect(token);
});

afterAll(async () => {
  await mcp?.close();
  await deleteUser(a);
});

function rawCall(headers: Record<string, string> = {}): Promise<Response> {
  return fetch(mcpUrl(), {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-11-25",
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  });
}

describe("correlação", () => {
  it("toda resposta traz x-correlation-id gerado pelo servidor", async () => {
    const response = await rawCall();
    expect(response.headers.get("x-correlation-id")).toMatch(UUID);
  });

  it("um id enviado pelo cliente é substituído", async () => {
    const forged = "11111111-1111-4111-8111-111111111111";
    const response = await rawCall({ "x-correlation-id": forged });
    const id = response.headers.get("x-correlation-id");
    expect(id).toMatch(UUID);
    expect(id).not.toBe(forged);
  });

  it("erro de ferramenta traz o correlation_id no ToolError", async () => {
    const r = await call(mcp, "get_assessment", {
      assessment_id: "00000000-0000-4000-8000-0000000000ff",
    });
    expect(r.isError).toBe(true);
    const error = JSON.parse(r.text.split("\n")[0] ?? "{}") as {
      code: string;
      correlation_id?: string;
    };
    expect(error.code).toBe("NOT_FOUND");
    expect(error.correlation_id).toMatch(UUID);
  });

  it("recusa de Origin também traz o identificador", async () => {
    const response = await rawCall({ origin: "https://site-estranho.example" });
    expect(response.status).toBe(403);
    const body = (await response.json()) as { correlation_id?: string };
    expect(body.correlation_id).toBe(response.headers.get("x-correlation-id"));
  });

  it("sem token: 401 com o desafio OAuth e o identificador", async () => {
    const response = await fetch(mcpUrl(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toMatch(/resource_metadata=/);
    expect(response.headers.get("x-correlation-id")).toMatch(UUID);
  });
});
