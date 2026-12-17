/**
 * Variáveis de ambiente dos scripts (Node 24 roda .ts direto). Lê `.env.local` da raiz, ignorado pelo
 * Git, e nunca imprime valores.
 *
 * `process.loadEnvFile` não sobrescreve variáveis já exportadas no shell (N-17 da PoC): um valor
 * exportado vence o arquivo.
 *
 * Ambientes: hoje `.env.local` aponta só para o projeto de teste. Quando a produção for autorizada,
 * ela terá arquivo próprio e os scripts exigirão escolha explícita do ambiente (S-11, e1-report).
 */
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("../..", import.meta.url));
export const ENV_FILE = `${ROOT}.env.local`;

export function loadEnv(): void {
  if (!existsSync(ENV_FILE)) throw new Error(".env.local não encontrado na raiz do repositório");
  process.loadEnvFile(ENV_FILE);
}

export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variável ${name} ausente em .env.local`);
  return value;
}

/**
 * Pares nome/valor do `.env.local`, sem carregar no ambiente. Para comparar valores (verificação de
 * segredos), nunca para imprimir. Devolve lista vazia se o arquivo não existir (ex.: CI).
 */
export function readEnvFileEntries(file = ENV_FILE): Array<[name: string, value: string]> {
  if (!existsSync(file)) return [];
  const entries: Array<[string, string]> = [];
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const [, name, raw] = match as unknown as [string, string, string];
    const value = raw.trim().replace(/^(["'])(.*)\1$/, "$2");
    if (value) entries.push([name, value]);
  }
  return entries;
}
