/**
 * Utilitários dos scripts da PoC (E0). Rodam com Node 24 direto (`node arquivo.ts`).
 * Lêem `.env.local` da raiz (ignorado pelo Git) e nunca imprimem segredos.
 */
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("../..", import.meta.url));

export function loadEnv(): void {
  const file = `${ROOT}.env.local`;
  if (!existsSync(file)) throw new Error(".env.local não encontrado na raiz do repositório");
  process.loadEnvFile(file);
}

export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variável ${name} ausente em .env.local`);
  return value;
}

/** Nomes de variáveis cujo valor nunca pode aparecer em saída, bundle ou commit. */
export const SECRET_ENV_NAMES = [
  "SUPABASE_SECRET_KEY",
  "SUPABASE_DB_PASSWORD",
  "SUPABASE_ACCESS_TOKEN",
  "POC_USER_A_PASSWORD",
  "POC_USER_B_PASSWORD",
  "GOOGLE_OAUTH_CLIENT_SECRET",
] as const;

export type Check = { name: string; ok: boolean; detail: string };

export function reporter() {
  const checks: Check[] = [];
  return {
    check(name: string, ok: boolean, detail = ""): boolean {
      checks.push({ name, ok, detail });
      console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
      return ok;
    },
    info(name: string, detail: string): void {
      console.log(`INFO  ${name} — ${detail}`);
    },
    finish(): never {
      const failed = checks.filter((c) => !c.ok).length;
      console.log(`\n${checks.length - failed}/${checks.length} verificações passaram.`);
      process.exit(failed === 0 ? 0 : 1);
    },
  };
}

export function base64url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

export function randomToken(size = 32): string {
  return base64url(crypto.getRandomValues(new Uint8Array(size)));
}

/** Acrescenta linhas ao .env.local garantindo quebra de linha antes (evita colar na última linha). */
export function appendEnvLines(lines: string[]): void {
  const file = `${ROOT}.env.local`;
  const current = existsSync(file) ? readFileSync(file, "utf8") : "";
  const prefix = current.length > 0 && !current.endsWith("\n") ? "\n" : "";
  appendFileSync(file, `${prefix}${lines.join("\n")}\n`, { mode: 0o600 });
}
