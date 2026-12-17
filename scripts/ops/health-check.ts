/**
 * Verificação de saúde (BE-10): tamanho do banco contra a cota do Free (faixas 70/85/95%), pausa de
 * gravações, clientes OAuth sem uso e idade do último backup. Só agregados; nada de conteúdo.
 * Sai com 0 (ok/aviso leve), 1 (atenção) ou 2 (crítico), para o agendador alertar.
 *
 * Uso: node scripts/ops/health-check.ts [--remote] [--backups <dir>] [--max-backup-age-hours <h>]
 *   --remote: projeto vinculado, só leitura (transação read only; exige autorização do proprietário).
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/env.ts";

const args = process.argv.slice(2);
const remote = args.includes("--remote");
const option = (name: string, fallback: string) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? (args[i + 1] as string) : fallback;
};
const backupsDir = option("--backups", join(ROOT, "private/backups"));
const maxBackupAgeHours = Number(option("--max-backup-age-hours", "26"));

const raw = execFileSync(
  join(ROOT, "node_modules/.bin/supabase"),
  [
    "db",
    "query",
    // Remoto: `--read-only` usa um papel sem acesso a app.health_snapshot (F-04 do
    // docs/e2e3-report.md); a consulta vai numa transação read only explícita e `--yes` só confirma
    // o alvo hospedado. Local: `--read-only` com o arquivo (o local não aceita vários comandos).
    ...(remote
      ? ["--remote", "--yes", "set transaction read only; select app.health_snapshot() as health"]
      : ["--read-only", "-f", "scripts/ops/health.sql"]),
    "-o",
    "json",
    "--agent",
    "no",
  ],
  { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
);
const start = Math.min(...["[", "{"].map((c) => raw.indexOf(c)).filter((i) => i >= 0));
const rows = JSON.parse(raw.slice(start)) as Array<{ health: Record<string, unknown> | string }>;
const cell = rows[0]?.health;
const health = (typeof cell === "string" ? JSON.parse(cell) : cell) as Record<string, unknown>;

/** Carimbo UTC dos diretórios de backup (AAAAMMDDTHHMMSSZ). */
function newestBackupAgeHours(): number | null {
  if (!existsSync(backupsDir)) return null;
  const stamps = readdirSync(backupsDir)
    .filter((d) => /^\d{8}T\d{6}Z$/.test(d))
    .sort();
  const last = stamps.at(-1);
  if (!last) return null;
  const iso = `${last.slice(0, 4)}-${last.slice(4, 6)}-${last.slice(6, 8)}T${last.slice(9, 11)}:${last.slice(11, 13)}:${last.slice(13, 15)}Z`;
  return (Date.now() - Date.parse(iso)) / 3_600_000;
}

const backupAge = newestBackupAgeHours();
const findings: Array<{ level: 1 | 2; what: string }> = [];
if (health["db_status"] === "critical")
  findings.push({ level: 2, what: "banco ≥ 95% da cota: pausar gravações e exportar" });
else if (health["db_status"] === "warn") findings.push({ level: 1, what: "banco ≥ 85% da cota" });
if (health["writes_paused"] === true) findings.push({ level: 1, what: "gravações pausadas" });
if (backupAge === null) findings.push({ level: 1, what: "nenhum backup encontrado no destino" });
else if (backupAge > maxBackupAgeHours)
  findings.push({ level: 1, what: `último backup há ${backupAge.toFixed(1)} h` });
if (Number(health["oauth_clients_unused"]) > 50) {
  findings.push({
    level: 1,
    what: "muitos clientes OAuth sem uso: rodar a limpeza (runbook de operação)",
  });
}

const level = Math.max(0, ...findings.map((f) => f.level));
console.log(
  JSON.stringify(
    {
      status: ["ok", "atenção", "crítico"][level],
      target: remote ? "remoto" : "local",
      db_usage_pct: health["db_usage_pct"],
      db_status: health["db_status"],
      users: health["users"],
      assessments: health["assessments"],
      assessments_last_24h: health["assessments_last_24h"],
      oauth_clients: health["oauth_clients"],
      oauth_clients_unused: health["oauth_clients_unused"],
      writes_paused: health["writes_paused"],
      last_backup_age_hours: backupAge === null ? null : Number(backupAge.toFixed(1)),
      findings: findings.map((f) => f.what),
    },
    null,
    2,
  ),
);
process.exit(level);
