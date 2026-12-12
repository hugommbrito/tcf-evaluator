/**
 * POC-11 / T0-09 — falhas simuladas no servidor MCP (exige POC_FAULT_INJECTION=on na função):
 *   fa11fa11-…  falha antes de gravar: erro retryable com JSON recuperável, nada no banco;
 *   c0ffee00-…  grava e "perde" a resposta: erro na 1ª vez, registro existe, retentativa → already_saved.
 * Uso: node scripts/poc/fault-injection.ts   (dados sintéticos do usuário A)
 */
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createClient } from "@supabase/supabase-js";
import { PocImportFile } from "@tcf/poc-contracts";
import { env, loadEnv, reporter } from "./lib.ts";
import { oauthAccessToken } from "./oauth-client.ts";

loadEnv();
const r = reporter();
const MCP_URL = `${env("SUPABASE_URL")}/functions/v1/mcp`;
const token = await oauthAccessToken(env("POC_USER_A_EMAIL"), env("POC_USER_A_PASSWORD"), MCP_URL);
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_PUBLISHABLE_KEY"), {
  global: { headers: { Authorization: `Bearer ${token}` } },
  auth: { persistSession: false },
});
const client = new Client({ name: "tcf-poc-fault-injection", version: "0.1.0" });
await client.connect(
  new StreamableHTTPClientTransport(new URL(MCP_URL), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  }),
);

function suffix(): string {
  return crypto.randomUUID().slice(8); // mantém o formato UUID v4 depois do prefixo reservado
}
async function save(request_id: string, task: number, score: number) {
  const result = await client.callTool({
    name: "save_test_assessment",
    arguments: { request_id, task, score },
  });
  const texts = (result.content as { type: string; text?: string }[])
    .map((c) => c.text ?? "")
    .join("\n");
  return {
    result,
    texts,
    structured: result.structuredContent as { id?: string; status?: string } | undefined,
  };
}
async function rows(request_id: string): Promise<string[]> {
  const { data } = await db.from("poc_assessments").select("id").eq("request_id", request_id);
  return (data ?? []).map((row) => row.id as string);
}
function recovery(texts: string): unknown {
  const match = texts.match(/\{"schema_version".*\}\]\}/);
  return match ? JSON.parse(match[0]) : null;
}

// 1. Falha antes de gravar ------------------------------------------------------------------------
const before = `fa11fa11${suffix()}`;
const failed = await save(before, 2, 13);
if (!failed.result.isError) {
  r.check(
    "injeção de falhas ligada (POC_FAULT_INJECTION=on)",
    false,
    "a gravação passou: segredo desligado?",
  );
  r.finish();
}
r.check(
  "antes do commit: erro TEMPORARILY_UNAVAILABLE retryable",
  /"code":"TEMPORARILY_UNAVAILABLE".*"retryable":true/.test(failed.texts),
);
r.check(
  "antes do commit: aviso explícito de NÃO salvo",
  failed.texts.includes("NÃO confirmado como salvo"),
);
const rec = recovery(failed.texts);
const parsed = PocImportFile.safeParse(rec);
r.check(
  "antes do commit: JSON recuperável passa no contrato do portal e é o mesmo registro",
  parsed.success &&
    parsed.data.records[0]?.request_id === before &&
    parsed.data.records[0]?.score === 13,
);
r.check("antes do commit: nada gravado", (await rows(before)).length === 0);

// 2. Grava e perde a resposta -------------------------------------------------------------------
const after = `c0ffee00${suffix()}`;
const lost = await save(after, 3, 15);
r.check(
  "depois do commit: cliente recebe erro retryable",
  lost.result.isError === true && lost.texts.includes('"retryable":true'),
);
const stored = await rows(after);
r.check("depois do commit: o registro existe no banco", stored.length === 1);
const retry = await save(after, 3, 15);
r.check(
  "retentativa com o mesmo request_id: already_saved com o mesmo id (sem duplicar)",
  retry.structured?.status === "already_saved" &&
    retry.structured.id === stored[0] &&
    (await rows(after)).length === 1,
  retry.structured?.status,
);

// 3. Controle ----------------------------------------------------------------------------------------
const normal = await save(crypto.randomUUID(), 1, 10);
r.check("request_id comum continua gravando normalmente", normal.structured?.status === "saved");

await client.close();
r.finish();
