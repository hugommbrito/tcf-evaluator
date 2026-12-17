/**
 * Criptografia dos backups (BE-09; revisada a partir da PoC): AES-256-GCM (confidencialidade + integridade) com chave derivada
 * por scrypt da senha BACKUP_PASSPHRASE (.env.local). Formato: "TCFB1" | salt(16) | iv(12) | tag(16) | dados.
 *
 * Uso: node scripts/backup/crypt.ts encrypt|decrypt <entrada> <saída>
 * A senha (BACKUP_PASSPHRASE) vem do ambiente ou do .env.local; em produção fica separada do destino do backup.
 */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { ENV_FILE, env, loadEnv } from "../lib/env.ts";

const MAGIC = Buffer.from("TCFB1");
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function key(passphrase: string, salt: Buffer): Buffer {
  return scryptSync(passphrase, salt, 32, SCRYPT);
}

// A senha pode vir do ambiente (ex.: injetada pelo gerenciador de senhas) sem .env.local.
if (existsSync(ENV_FILE)) loadEnv();
const [mode, input, output] = process.argv.slice(2);
if (!mode || !input || !output || !["encrypt", "decrypt"].includes(mode)) {
  console.error("uso: backup-crypt.ts encrypt|decrypt <entrada> <saída>");
  process.exit(2);
}
const passphrase = env("BACKUP_PASSPHRASE");

if (mode === "encrypt") {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(passphrase, salt), iv);
  const data = Buffer.concat([cipher.update(readFileSync(input)), cipher.final()]);
  writeFileSync(output, Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), data]), {
    mode: 0o600,
  });
} else {
  const blob = readFileSync(input);
  if (!blob.subarray(0, MAGIC.length).equals(MAGIC))
    throw new Error("arquivo não é um backup TCFB1");
  let offset = MAGIC.length;
  const take = (n: number) => {
    const part = blob.subarray(offset, offset + n);
    offset += n;
    return part;
  };
  const salt = take(16);
  const iv = take(12);
  const tag = take(16);
  const decipher = createDecipheriv("aes-256-gcm", key(passphrase, salt), iv);
  decipher.setAuthTag(tag);
  const data = Buffer.concat([decipher.update(blob.subarray(offset)), decipher.final()]);
  writeFileSync(output, data, { mode: 0o600 });
}
