/**
 * Verificação de segredos antes de publicar (BE-01; repositório público, ADR-11).
 *
 *   node scripts/security/check-secrets.ts --staged    linhas acrescentadas no diff staged
 *                                                       (rodar antes de cada commit)
 *   node scripts/security/check-secrets.ts --tracked   todos os arquivos versionados (CI e `pnpm check`)
 *
 * Compara com os valores reais do `.env.local` (quando existe) e com padrões genéricos de
 * credenciais. Nunca imprime valores: só o nome da variável ou do padrão e o arquivo.
 * Sai com código 1 se encontrar algo.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, readEnvFileEntries } from "../lib/env.ts";
import { addedLinesByFile, type Finding, scanText, sensitiveValues } from "./scan.ts";

// Sem exclusões: o lockfile e os próprios scan.ts/scan.test.ts também são conferidos (os testes
// montam as credenciais falsas em tempo de execução, então o código-fonte não dispara os padrões).

function git(args: string[]): string {
  return execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
}

const mode = process.argv[2];
if (mode !== "--staged" && mode !== "--tracked") {
  console.error("uso: check-secrets.ts --staged | --tracked");
  process.exit(2);
}

const values = sensitiveValues(readEnvFileEntries());
const findings: Finding[] = [];
let scanned = 0;

if (mode === "--staged") {
  const diff = git(["diff", "--cached", "--no-color", "--unified=0", "--no-ext-diff"]);
  for (const [file, added] of addedLinesByFile(diff)) {
    scanned++;
    findings.push(...scanText(added, file, values));
  }
} else {
  for (const file of git(["ls-files", "-z"]).split("\0").filter(Boolean)) {
    let content: string;
    try {
      content = readFileSync(join(ROOT, file), "utf8");
    } catch {
      continue; // arquivo apagado na árvore de trabalho
    }
    scanned++;
    findings.push(...scanText(content, file, values));
  }
}

for (const f of findings) {
  const what = f.kind === "env" ? `valor de ${f.name} (.env.local)` : f.name;
  console.error(`SEGREDO: ${what} em ${f.location}`);
}
console.log(
  `${scanned} arquivo(s) conferido(s) [${mode.slice(2)}], ${values.length} valor(es) do .env.local` +
    ` e padrões genéricos: ${findings.length ? `${findings.length} achado(s)` : "nada encontrado"}`,
);
process.exit(findings.length ? 1 : 0);
