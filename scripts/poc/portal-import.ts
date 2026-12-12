/**
 * POC-12 / T0-10 — caminho do portal sem navegador: sessão comum por senha (como o login do
 * portal), arquivo de importação validado pelo contrato, gravação pela RPC idempotente, leitura
 * com RLS e exportação no mesmo formato. Confere também a marcação de origem e o isolamento A/B.
 *
 * Uso: node scripts/poc/portal-import.ts   (dados sintéticos dos usuários A e B)
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  type PocImportFile as ImportFile,
  PocImportFile,
  toPocImportFile,
} from "@tcf/poc-contracts";
import { env, loadEnv, reporter } from "./lib.ts";
import { oauthAccessToken } from "./oauth-client.ts";

loadEnv();
const r = reporter();
const URL_ = env("SUPABASE_URL");
const KEY = env("SUPABASE_PUBLISHABLE_KEY");

async function portalSession(email: string, password: string): Promise<SupabaseClient> {
  const client = createClient(URL_, KEY, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`login ${email}: ${error.message}`);
  return client;
}

type Row = { id: string; request_id: string; task: number; score: number; source: string | null };

async function list(client: SupabaseClient): Promise<Row[]> {
  const { data, error } = await client
    .from("poc_assessments")
    .select("id, request_id, task, score, source")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`listar: ${error.message}`);
  return data as Row[];
}

/** O mesmo laço da página: valida o arquivo inteiro e grava registro a registro pela RPC. */
async function importFile(client: SupabaseClient, raw: unknown): Promise<string[] | "recusado"> {
  const parsed = PocImportFile.safeParse(raw);
  if (!parsed.success) return "recusado";
  const outcomes: string[] = [];
  for (const record of parsed.data.records) {
    const { data, error } = await client
      .rpc("save_test_assessment", {
        p_request_id: record.request_id,
        p_task: record.task,
        p_score: record.score,
      })
      .single();
    outcomes.push(
      error
        ? error.message === "IDEMPOTENCY_CONFLICT"
          ? "conflict"
          : "error"
        : String((data as { status: string }).status),
    );
  }
  return outcomes;
}

const portalA = await portalSession(env("POC_USER_A_EMAIL"), env("POC_USER_A_PASSWORD"));
const portalB = await portalSession(env("POC_USER_B_EMAIL"), env("POC_USER_B_PASSWORD"));

// 1. Arquivos inválidos são recusados antes de tocar o banco -----------------------------------
const valid: ImportFile = {
  schema_version: "poc-import-0.1",
  records: [
    { request_id: crypto.randomUUID(), task: 1, score: 9 },
    { request_id: crypto.randomUUID(), task: 3, score: 16 },
  ],
};
const forgedOwner = { ...valid, records: [{ ...valid.records[0], user_id: crypto.randomUUID() }] };
const forgedSource = { ...valid, records: [{ ...valid.records[0], source: "mcp" }] };
r.check("arquivo com user_id é recusado", (await importFile(portalA, forgedOwner)) === "recusado");
r.check(
  "arquivo que tenta se declarar mcp é recusado",
  (await importFile(portalA, forgedSource)) === "recusado",
);
r.check(
  "versão desconhecida é recusada",
  (await importFile(portalA, { ...valid, schema_version: "v9" })) === "recusado",
);
r.check(
  "nada foi gravado pelos arquivos recusados",
  !(await list(portalA)).some((row) => row.request_id === valid.records[0]?.request_id),
);

// 2. Importação válida, reimportação e conflito ---------------------------------------------------
const first = await importFile(portalA, valid);
r.check(
  "importação válida: os 2 registros entram",
  JSON.stringify(first) === '["saved","saved"]',
  JSON.stringify(first),
);
const again = await importFile(portalA, valid);
r.check(
  "reimportar o mesmo arquivo não duplica",
  JSON.stringify(again) === '["already_saved","already_saved"]',
  JSON.stringify(again),
);
const conflict = await importFile(portalA, {
  ...valid,
  records: [{ ...valid.records[0], score: 20 }],
});
r.check(
  "mesmo request_id com outra nota: conflito",
  JSON.stringify(conflict) === '["conflict"]',
  JSON.stringify(conflict),
);

const rowsA = await list(portalA);
const imported = rowsA.filter((row) =>
  valid.records.some((rec) => rec.request_id === row.request_id),
);
r.check("portal lista os importados (RLS do titular)", imported.length === 2);
r.check(
  "origem marcada pelo banco: manual_import",
  imported.every((row) => row.source === "manual_import"),
);

// 3. Exportação → importação (ida e volta) ---------------------------------------------------------
const exported = toPocImportFile(rowsA.slice(0, 50));
r.check(
  "exportação passa no contrato de importação",
  PocImportFile.safeParse(exported).success,
  `${exported.records.length} registros`,
);
const roundTrip = await importFile(portalA, exported);
r.check(
  "reimportar a exportação: tudo already_saved, nada novo",
  roundTrip !== "recusado" &&
    roundTrip.every((o) => o === "already_saved") &&
    (await list(portalA)).length === rowsA.length,
  roundTrip === "recusado" ? "recusado" : `${roundTrip.length} registros`,
);

// 4. Isolamento ------------------------------------------------------------------------------------
const rowsB = await list(portalB);
r.check(
  "B não vê os importados de A",
  !rowsB.some((row) => imported.some((i) => i.id === row.id)),
  `${rowsB.length} linhas de B`,
);

// 5. Caminho MCP marca 'mcp' (comparação de origem) ----------------------------------------------
const mcpUrl = `${URL_}/functions/v1/mcp`;
const oauthA = await oauthAccessToken(env("POC_USER_A_EMAIL"), env("POC_USER_A_PASSWORD"), mcpUrl);
const viaOAuth = createClient(URL_, KEY, {
  global: { headers: { Authorization: `Bearer ${oauthA}` } },
  auth: { persistSession: false },
});
const mcpRequest = crypto.randomUUID();
await viaOAuth
  .rpc("save_test_assessment", { p_request_id: mcpRequest, p_task: 2, p_score: 13 })
  .single();
const mcpRow = (await list(portalA)).find((row) => row.request_id === mcpRequest);
r.check(
  "gravação com token do cliente OAuth aparece no portal como mcp",
  mcpRow?.source === "mcp",
  mcpRow?.source ?? "não encontrada",
);

r.finish();
