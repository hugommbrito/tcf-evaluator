/**
 * Tipos de domínio básicos (ARCHITECTURE §5–§6, PRD §5). Valores e faixas fixos; regras pedagógicas
 * (contagem FEI, coerência nota × CECRL × NCLC pela tabela IRCC) entram no COR-02/COR-03 (E2).
 */
import { z } from "zod";

/** Versões de contrato que o servidor aceita (NFR-09). Uma versão nova entra aqui antes de ser usada. */
export const SUPPORTED_SCHEMA_VERSIONS = ["0.1.0"] as const;
export const SchemaVersion = z.enum(SUPPORTED_SCHEMA_VERSIONS);

/** Versão semântica simples (plugin, metodologia, política de privacidade). */
export const SemVer = z
  .string()
  .max(32)
  .regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/, "versão semântica esperada (ex.: 1.0.0)");

/** Tâche 1, 2 ou 3. */
export const TaskType = z.int().min(1).max(3);
export type TaskType = z.infer<typeof TaskType>;

/** Avaliação de uma tarefa isolada ou dentro de uma prova completa (PRD FR-02). */
export const AssessmentMode = z.enum(["individual", "complete"]);
export type AssessmentMode = z.infer<typeof AssessmentMode>;

/** Nota pedagógica inteira sobre 20. */
export const Score20 = z.int().min(0).max(20);

/** Faixa fechada de notas; um ponto único usa `score`, não faixa. */
export const ScoreRange = z
  .strictObject({ min: Score20, max: Score20 })
  .refine((r) => r.min < r.max, { message: "faixa precisa de min < max", path: ["max"] });

/** Níveis CECRL usados na metodologia FEI, mais "A1 non atteint" e desconhecido. */
export const CEFR_LEVELS = [
  "A1_non_atteint",
  "A1",
  "A2",
  "B1",
  "B2",
  "C1",
  "C2",
  "unknown",
] as const;
export const CefrLevel = z.enum(CEFR_LEVELS);
export type CefrLevel = z.infer<typeof CefrLevel>;

/** NCLC de Expression écrite (tabela IRCC: 4 a 10). */
export const Nclc = z.int().min(4).max(10);
export const NclcRange = z
  .strictObject({ min: Nclc, max: Nclc })
  .refine((r) => r.min < r.max, { message: "faixa precisa de min < max", path: ["max"] });

/** Trecho de texto em índices UTF-16 (JavaScript), fim exclusivo (ARCHITECTURE §6.2). */
export const Span = z
  .strictObject({ start: z.int().min(0), end: z.int().min(1) })
  .refine((s) => s.start < s.end, { message: "trecho precisa de start < end", path: ["end"] });
export type Span = z.infer<typeof Span>;

/** Códigos estáveis de categoria de erro (PRD §6.1); rótulos traduzíveis ficam na interface. */
export const ERROR_CATEGORIES = [
  "spelling",
  "grammar_agreement",
  "verb_tense_mood",
  "preposition",
  "pronoun",
  "syntax",
  "lexicon",
  "cohesion",
  "register",
  "other",
] as const;
export const ErrorCategory = z.enum(ERROR_CATEGORIES);
export type ErrorCategory = z.infer<typeof ErrorCategory>;

/** Identificador curto e estável (códigos de conformidade, referências). */
export const Slug = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9_.-]*$/, "use letras minúsculas, dígitos, _ . -");

/** Limites de tamanho (S-08, BE-07). Generosos para o EE; barram abuso e payload acidental. */
export const LIMITS = {
  /** Tamanho máximo do corpo de uma requisição ao MCP, em bytes. */
  requestBytes: 262_144,
  originalTextChars: 20_000,
  promptTextChars: 10_000,
  sourceDocumentChars: 10_000,
  sectionChars: 30_000,
  shortTextChars: 2_000,
  evidenceItems: 20,
  errors: 300,
  references: 50,
  complianceItems: 30,
  limitations: 20,
  pageSize: 50,
} as const;

/** Texto livre curto (explicações, limitações, evidências). */
export const ShortText = z.string().min(1).max(LIMITS.shortTextChars);

/** Pelo menos um caractere que não seja espaço. */
export function nonBlank(max: number) {
  return z
    .string()
    .max(max)
    .refine((s) => s.trim().length > 0, { message: "não pode ser vazio" });
}
