/**
 * Cliente MCP oficial contra a função `mcp` do stack local, autenticado com um token (OAuth ou não).
 */
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { mcpUrl } from "./oauth.ts";

/** Ferramentas que o servidor MCP expõe; cada item do backlog acrescenta as suas. */
export const EXPECTED_TOOLS = [
  "compare_revisions",
  "count_words",
  "delete_assessment",
  "delete_production",
  "get_assessment",
  "get_error_patterns",
  "get_operation_receipt",
  "get_progress",
  "list_assessments",
  "get_profile",
  "revoke_consent",
  "save_assessment",
  "save_exam_assessment",
  "show_dashboard",
  "update_profile",
].sort();

export async function connect(token: string | null): Promise<Client> {
  const client = new Client({ name: "tcf-integration", version: "0.1.0" });
  const headers: Record<string, string> = token ? { authorization: `Bearer ${token}` } : {};
  await client.connect(
    new StreamableHTTPClientTransport(new URL(mcpUrl()), { requestInit: { headers } }),
  );
  return client;
}

/** Tenta conectar e listar; devolve o código de erro da recusa ou null se foi aceito. */
export async function rejection(token: string | null): Promise<string | null> {
  try {
    const client = await connect(token);
    await client.listTools();
    await client.close();
    return null;
  } catch (error) {
    const message = String(error instanceof Error ? error.message : error);
    return message.match(/"code":"([A-Z_]+)"/)?.[1] ?? message.slice(0, 160);
  }
}

export type ToolCall = {
  isError: boolean;
  structured: Record<string, unknown> | undefined;
  text: string;
};

export async function call(
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
): Promise<ToolCall> {
  const result = await client.callTool({ name, arguments: args });
  const content = (result.content ?? []) as Array<{ type: string; text?: string }>;
  return {
    isError: result.isError === true,
    structured: result.structuredContent as Record<string, unknown> | undefined,
    text: content.map((c) => c.text ?? "").join("\n"),
  };
}

/** Código do ToolError devolvido numa chamada com erro. */
export function errorCode(result: ToolCall): string | null {
  const match = result.text.match(/"code":"([A-Z_]+)"/);
  return match?.[1] ?? null;
}
