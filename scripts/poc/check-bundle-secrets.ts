/**
 * Falha se o valor real de algum segredo do .env.local aparecer no build do poc-web.
 * Compara valores, não prefixos: o supabase-js cita o prefixo `sb_secret_` no próprio código.
 * Uso: node scripts/poc/check-bundle-secrets.ts [diretório]  (padrão: apps/poc-web/dist)
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { loadEnv, ROOT, SECRET_ENV_NAMES } from "./lib.ts";

loadEnv();
const dir = process.argv[2] ?? join(ROOT, "apps/poc-web/dist");

function files(path: string): string[] {
  return statSync(path).isDirectory()
    ? readdirSync(path).flatMap((name) => files(join(path, name)))
    : [path];
}

const secrets = SECRET_ENV_NAMES.map((name) => [name, process.env[name] ?? ""] as const).filter(
  ([, value]) => value.length >= 8,
);

let leaks = 0;
for (const file of files(dir)) {
  const content = readFileSync(file, "utf8");
  for (const [name, value] of secrets) {
    if (content.includes(value)) {
      leaks++;
      console.error(`VAZAMENTO: valor de ${name} encontrado em ${file.replace(ROOT, "")}`);
    }
  }
}
console.log(
  `${secrets.length} segredos conferidos em ${dir.replace(ROOT, "")}: ${leaks ? "FALHOU" : "ok"}`,
);
process.exit(leaks ? 1 : 0);
