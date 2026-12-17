/**
 * Busca de segredos em texto (BE-01, NFR-04, ADR-11). Funções puras, testadas em scan.test.ts.
 *
 * Duas fontes:
 *   1. Valores reais do `.env.local`: qualquer valor com 8+ caracteres, exceto os nomes declarados
 *      públicos abaixo. Pega também identificadores (ref e URL do projeto), que o repositório público
 *      não pode conter.
 *   2. Padrões genéricos de credenciais, para quando o `.env.local` não existe (CI) ou o segredo
 *      não está nele.
 *
 * Os achados citam o nome da variável ou do padrão e a localização, nunca o valor.
 */

/**
 * Variáveis do `.env.local` cujos valores são públicos por desenho: e-mails sintéticos example.com e o
 * endereço do site de teste (página pública de login e consentimento, já citada nos runbooks da PoC).
 */
export const PUBLIC_ENV_NAMES: ReadonlySet<string> = new Set([
  "POC_USER_A_EMAIL",
  "POC_USER_B_EMAIL",
  "WEB_URL",
]);

/**
 * No build do site (bundle), estes valores são públicos por desenho: URL do projeto e chave
 * publicável vão ao navegador (quem protege os dados é a RLS). O ref do projeto é parte da URL, então
 * também aparece (F-03 do docs/e2e3-report.md). Todo o resto continua proibido.
 */
export const PUBLIC_IN_BUNDLE_NAMES: ReadonlySet<string> = new Set([
  "SUPABASE_PROJECT_REF",
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
]);
export const PUBLIC_IN_BUNDLE_PATTERNS: ReadonlySet<string> = new Set([
  "chave publicável do Supabase",
  "URL de projeto Supabase",
]);

/** Valores mais curtos que isso dão falso positivo demais para valerem a comparação. */
export const MIN_SECRET_LENGTH = 8;

export type SecretPattern = { name: string; regex: RegExp };

export const SECRET_PATTERNS: readonly SecretPattern[] = [
  { name: "JWT", regex: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  { name: "chave secreta do Supabase", regex: /\bsb_secret_[A-Za-z0-9_-]{16,}/ },
  { name: "chave publicável do Supabase", regex: /\bsb_publishable_[A-Za-z0-9_-]{16,}/ },
  { name: "token pessoal do Supabase", regex: /\bsbp_[a-f0-9]{32,}/ },
  { name: "URL de projeto Supabase", regex: /\b[a-z]{20}\.supabase\.(?:co|in)\b/ },
  { name: "segredo de cliente Google", regex: /\bGOCSPX-[A-Za-z0-9_-]{20,}/ },
  { name: "chave de API Google", regex: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: "token do GitHub", regex: /\b(?:ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{30,}/ },
  { name: "chave privada", regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

export type Finding = { location: string; kind: "env" | "pattern"; name: string };

/** Valores do `.env.local` que não podem aparecer em nada versionado. */
export function sensitiveValues(
  entries: ReadonlyArray<readonly [string, string]>,
  allowed: ReadonlySet<string> = new Set(),
): Array<[name: string, value: string]> {
  return entries
    .filter(
      ([name, value]) =>
        !PUBLIC_ENV_NAMES.has(name) && !allowed.has(name) && value.length >= MIN_SECRET_LENGTH,
    )
    .map(([name, value]) => [name, value]);
}

/** Procura valores do `.env.local` e padrões de credenciais em um texto. */
export function scanText(
  text: string,
  location: string,
  values: ReadonlyArray<readonly [string, string]>,
  skipPatterns: ReadonlySet<string> = new Set(),
): Finding[] {
  const findings: Finding[] = [];
  for (const [name, value] of values) {
    if (text.includes(value)) findings.push({ location, kind: "env", name });
  }
  for (const { name, regex } of SECRET_PATTERNS) {
    if (!skipPatterns.has(name) && regex.test(text))
      findings.push({ location, kind: "pattern", name });
  }
  return findings;
}

/**
 * Linhas acrescentadas de um diff unificado, agrupadas por arquivo. Linhas removidas não importam:
 * o que sai do repositório não é publicado de novo.
 */
export function addedLinesByFile(diff: string): Map<string, string> {
  const files = new Map<string, string>();
  let current: string | undefined;
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ ")) {
      const path = line.slice(4).trim();
      current = path === "/dev/null" ? undefined : path.replace(/^b\//, "");
      continue;
    }
    if (current && line.startsWith("+")) {
      files.set(current, `${files.get(current) ?? ""}${line.slice(1)}\n`);
    }
  }
  return files;
}
