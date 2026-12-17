/**
 * Segredos da função `mcp` no projeto hospedado, pela Management API (bloco A do E2/E3).
 *
 * Por que não `supabase secrets set`: na CLI 3.6.0 ele envia também os segredos de
 * `edge_runtime.secrets` do `supabase/config.jsonc`, que são só do stack local (MCP_PUBLIC_URL com
 * 127.0.0.1, Origin do Inspector local). No hospedado a origem pública vem de SUPABASE_URL e o
 * MCP não aceita Origin de navegador (F-02 do docs/e2e3-report.md).
 *
 * Define PORTAL_URL = WEB_URL/ (página da conta indicada quando falta consentimento) e remove os
 * nomes que só valem no local. Sem `--apply`, só mostra o que mudaria. Nunca imprime valores.
 * MUDANÇA REMOTA com `--apply`: só com autorização do proprietário (projeto de teste).
 *
 * Uso: node scripts/ops/function-secrets.ts [--apply]
 * Requer em .env.local: SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_REF, WEB_URL.
 */
import { env, loadEnv } from "../lib/env.ts";

loadEnv();
const token = env("SUPABASE_ACCESS_TOKEN");
const ref = env("SUPABASE_PROJECT_REF");
const webUrl = env("WEB_URL").replace(/\/$/, "");
const apply = process.argv.includes("--apply");

/** Só do stack local (supabase/config.jsonc → edge_runtime.secrets); nunca no hospedado. */
const LOCAL_ONLY = ["MCP_PUBLIC_URL", "MCP_ALLOWED_ORIGINS"] as const;

const api = `https://api.supabase.com/v1/projects/${ref}/secrets`;
const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };

async function names(): Promise<string[]> {
  const res = await fetch(api, { headers });
  if (!res.ok) throw new Error(`GET secrets: HTTP ${res.status}`);
  return ((await res.json()) as Array<{ name: string }>).map((s) => s.name).sort();
}

const before = await names();
const toRemove = LOCAL_ONLY.filter((n) => before.includes(n));
console.log(`Remover (só locais): ${toRemove.length ? toRemove.join(", ") : "nenhum"}`);
console.log("Definir: PORTAL_URL = <WEB_URL>/");
if (!apply) {
  console.log("Simulação. Rode com --apply (autorização do proprietário).");
  process.exit(0);
}
if (toRemove.length) {
  const res = await fetch(api, { method: "DELETE", headers, body: JSON.stringify(toRemove) });
  if (!res.ok) throw new Error(`DELETE secrets: HTTP ${res.status}`);
}
const set = await fetch(api, {
  method: "POST",
  headers,
  body: JSON.stringify([{ name: "PORTAL_URL", value: `${webUrl}/` }]),
});
if (!set.ok) throw new Error(`POST secrets: HTTP ${set.status}`);
const after = await names();
const leftovers = LOCAL_ONLY.filter((n) => after.includes(n));
console.log(`Segredos agora: ${after.filter((n) => !n.startsWith("SUPABASE_")).join(", ")}`);
if (leftovers.length || !after.includes("PORTAL_URL")) {
  console.log("Ainda divergente.");
  process.exit(1);
}
console.log("Aplicado.");
