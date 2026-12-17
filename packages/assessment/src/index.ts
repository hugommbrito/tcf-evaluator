/**
 * Regras determinísticas do Corrector (ARCHITECTURE §4, §6.2), compartilhadas por Node e Deno.
 * O backend não avalia a língua nem inventa nota: conta, confere limites e verifica coerência.
 */
export * from "./count.ts";
export * from "./diff.ts";
export * from "./limits.ts";
export * from "./scale.ts";
export * from "./sections.ts";
