/**
 * Contratos compartilhados entre o servidor MCP (Deno), o portal e os scripts (Node).
 * ARCHITECTURE §5–§7. Todo objeto é estrito: nenhum titular, origem ou campo extra (ADR-05, ADR-16).
 */
export * from "./account.ts";
export * from "./assessment.ts";
export * from "./core.ts";
export * from "./counting.ts";
export * from "./deletion.ts";
export * from "./domain.ts";
export * from "./errors.ts";
export * from "./errors-patterns.ts";
export * from "./exam.ts";
export * from "./progress.ts";
export * from "./queries.ts";
export * from "./receipt.ts";
export * from "./revisions.ts";
