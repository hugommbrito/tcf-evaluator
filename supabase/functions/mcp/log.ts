/**
 * Log estruturado da função (ARCHITECTURE §12; BE-10 amplia): uma linha JSON por evento, só com
 * campos técnicos (evento, ferramenta, código de erro). Nunca texto do usuário, enunciado, token,
 * e-mail ou corpo de requisição.
 */
type Level = "info" | "warn" | "error";
type Field = string | number | boolean | null;

export function log(level: Level, event: string, fields: Record<string, Field> = {}): void {
  const line = JSON.stringify({ level, event, ...fields });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}
