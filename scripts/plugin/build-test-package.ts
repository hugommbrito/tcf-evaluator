/**
 * Monta o pacote de TESTE (identidade separada do produto) em private/plugins/, com o endereço do MCP do
 * projeto de teste, valida e gera o ZIP (uma pasta raiz). Saída fora do Git. NÃO instala nem publica:
 * a instalação no app desktop é do proprietário (guia de teste do E2/E3).
 *
 * Uso: node scripts/plugin/build-test-package.ts
 * Requer em .env.local: SUPABASE_URL (o endereço do MCP vai para o pacote, que é privado).
 */
import { execFileSync } from "node:child_process";
import { rmSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { env, loadEnv, ROOT, readEnvFileEntries } from "../lib/env.ts";
import { assemblePackage, TEST_PACKAGE_NAME, validatePackage } from "./package-rules.ts";

loadEnv();
const OUT = join(ROOT, "private", "plugins");
const mcpUrl = `${env("SUPABASE_URL").replace(/\/$/, "")}/functions/v1/mcp`;
const pkg = assemblePackage(ROOT, OUT, mcpUrl);

// O endereço do projeto vai no pacote por desenho (é o servidor que o ChatGPT chama); o resto não.
const PUBLIC_IN_PACKAGE = new Set([
  "SUPABASE_URL",
  "VITE_SUPABASE_URL",
  "SUPABASE_PROJECT_REF",
  "WEB_URL",
  "POC_USER_A_EMAIL",
  "POC_USER_B_EMAIL",
]);
const secrets = readEnvFileEntries()
  .filter(([name]) => !PUBLIC_IN_PACKAGE.has(name))
  .map(([, value]) => value);
const checks = validatePackage(pkg, secrets);

const version = "0.1.0";
const zip = join(OUT, `${TEST_PACKAGE_NAME}-${version}.zip`);
rmSync(zip, { force: true });
execFileSync("zip", ["-X", "-q", "-r", zip, TEST_PACKAGE_NAME, "-x", "*.DS_Store"], { cwd: OUT });
const listing = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8" }).trim().split("\n");
const roots = new Set(listing.map((entry) => entry.split("/")[0]));
checks.push({
  name: "ZIP com uma única pasta raiz",
  ok: roots.size === 1 && roots.has(TEST_PACKAGE_NAME),
});
checks.push({
  name: "ZIP até 100 MB e 5.000 entradas",
  ok: statSync(zip).size <= 100 * 1024 * 1024 && listing.length <= 5000,
  detail: `${(statSync(zip).size / 1024).toFixed(1)} KiB, ${listing.length} entradas`,
});

let failed = 0;
for (const c of checks) {
  if (!c.ok) failed++;
  console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.name}${c.detail ? ` (${c.detail})` : ""}`);
}
const sha = execFileSync("shasum", ["-a", "256", zip], { encoding: "utf8" }).slice(0, 16);
console.log(`\npacote: ${relative(ROOT, pkg)}\nzip: ${relative(ROOT, zip)} (sha256 ${sha}…)`);
console.log(`${checks.length - failed}/${checks.length} verificações passaram.`);
process.exit(failed ? 1 : 0);
