/**
 * TRK-07 — widget MCP Apps pelo cliente MCP oficial (como o host faz): recurso versionado com o MIME
 * de MCP App, CSP sem domínios, HTML único sem rede nem credenciais, ferramenta `show_dashboard` ligada
 * ao recurso e com resumo em texto (fallback sem widget). Stack local.
 */
import type { Client } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { call, connect } from "./lib/mcp.ts";
import { oauthTokens } from "./lib/oauth.ts";
import { createUser, deleteUser, type TestUser } from "./lib/stack.ts";

const URI = "ui://tcf/dashboard-v1.html";
let user: TestUser;
let mcp: Client;

beforeAll(async () => {
  user = await createUser("widget");
  mcp = await connect((await oauthTokens(user)).accessToken);
});

afterAll(async () => {
  await mcp?.close();
  await deleteUser(user);
});

describe("widget MCP Apps", () => {
  it("recurso listado com o MIME de MCP App", async () => {
    const { resources } = await mcp.listResources();
    const r = resources.find((x) => x.uri === URI);
    expect(r?.mimeType).toBe("text/html;profile=mcp-app");
  });

  it("HTML único, sem rede, sem credenciais, CSP sem domínios externos", async () => {
    const { contents } = await mcp.readResource({ uri: URI });
    const html = String((contents[0] as { text?: string }).text ?? "");
    const meta = (contents[0] as { _meta?: { ui?: { csp?: unknown; prefersBorder?: boolean } } })
      ._meta;
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+href=/);
    expect(html).not.toMatch(/sb_(secret|publishable)_|eyJhbGciOi|\.supabase\.co/);
    expect(html).not.toMatch(/fetch\(["']https?:/);
    expect(meta?.ui?.csp).toEqual({ connectDomains: [], resourceDomains: [] });
    expect(meta?.ui?.prefersBorder).toBe(true);
  });

  it("show_dashboard: só leitura, ligada ao recurso, com resumo em texto", async () => {
    const tool = (await mcp.listTools()).tools.find((t) => t.name === "show_dashboard");
    expect(tool?.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    expect((tool?._meta as { ui?: { resourceUri?: string } } | undefined)?.ui?.resourceUri).toBe(
      URI,
    );
    const r = await call(mcp, "show_dashboard", { tab: "evolution" });
    expect(r.isError).toBe(false);
    expect(r.structured?.["target"]).toMatchObject({ status: "no_target" });
    expect(r.text).toMatch(/o resumo acima vale sem ele/);
  });

  it("ferramentas de dados não abrem o painel (sem renderização repetida)", async () => {
    const tools = (await mcp.listTools()).tools.filter((t) => t.name !== "show_dashboard");
    expect(tools.every((t) => !(t._meta as { ui?: unknown } | undefined)?.ui)).toBe(true);
  });
});
