/**
 * Contrato de gravação de uma avaliação de tarefa (`save_assessment`, ARCHITECTURE §6–§7.1).
 *
 * Regras de estrutura verificadas aqui (o banco repete as essenciais):
 *   - sem titular, origem (`source_kind`, ADR-16), datas ou IDs gerados pelo servidor;
 *   - vínculo explícito: exercício novo, revisão de uma versão (mesma produção) ou reavaliação do
 *     mesmo texto, nunca mistura;
 *   - Tâche 3 é a única com documentos e delimitação de partes;
 *   - cada erro ancorado no texto original (o trecho precisa bater);
 *   - `complete` exige as sete seções, as três dimensões FEI, texto corrigido e exemplo aprimorado;
 *     `partial` exige limitações justificadas; nunca nota inventada (nota e faixa nulas exigem
 *     limitação).
 * Coerência nota × CECRL × NCLC pelas tabelas da metodologia (COR-03, packages/assessment).
 * O mapeamento fino das sete seções é refinado no COR-04 (E2), com nova versão de contrato.
 */
import { z } from "zod";
import { estimateIssues } from "../../assessment/src/scale.ts";
import { RequestId } from "./core.ts";
import {
  AssessmentMode,
  CefrLevel,
  ErrorCategory,
  LIMITS,
  Nclc,
  NclcRange,
  nonBlank,
  SchemaVersion,
  Score20,
  ScoreRange,
  SemVer,
  ShortText,
  Slug,
  Span,
  TaskType,
} from "./domain.ts";

export const SECTION_IDS = [
  "original",
  "corrected",
  "evaluation",
  "error_analysis",
  "suggestions",
  "improved",
  "observations",
] as const;
export const SectionId = z.enum(SECTION_IDS);
export type SectionId = z.infer<typeof SectionId>;

/**
 * Estimativa (ARCHITECTURE §6.2). Nota pontual e/ou faixa; ambas nulas = indeterminada, com
 * limitação obrigatória. `nclc_kind`: `conditional` (tarefa isolada) ou `global_estimate` (prova).
 */
export function estimateSchema(kind: "conditional" | "global_estimate") {
  return z
    .strictObject({
      score: Score20.nullable(),
      range: ScoreRange.nullable(),
      cefr: CefrLevel.nullable(),
      nclc: Nclc.nullable(),
      nclc_range: NclcRange.nullable(),
      nclc_kind: z.literal(kind),
      limitations: z.array(ShortText).max(LIMITS.limitations),
    })
    .superRefine((e, ctx) => {
      if (
        e.score !== null &&
        e.range !== null &&
        (e.score < e.range.min || e.score > e.range.max)
      ) {
        ctx.addIssue({ code: "custom", message: "nota fora da faixa informada", path: ["score"] });
      }
      if (e.score === null && e.range === null && e.limitations.length === 0) {
        ctx.addIssue({
          code: "custom",
          message: "estimativa indeterminada exige limitação explicada",
          path: ["limitations"],
        });
      }
      if (e.nclc !== null && e.nclc_range !== null) {
        ctx.addIssue({
          code: "custom",
          message: "use nclc ou nclc_range, não os dois",
          path: ["nclc_range"],
        });
        return;
      }
      // COR-03: nota × CECRL (grade da FEI, p. 25) × NCLC (tabela do IRCC, p. 2), sem extrapolação.
      for (const issue of estimateIssues(e)) {
        ctx.addIssue({ code: "custom", message: issue.message, path: [issue.path] });
      }
    });
}
export const TaskEstimate = estimateSchema("conditional");
export const GlobalEstimate = estimateSchema("global_estimate");

export const Compliance = z.strictObject({
  items: z
    .array(
      z.strictObject({
        code: Slug,
        status: z.enum(["ok", "risk", "not_compliant", "not_verifiable"]),
        detail: ShortText,
      }),
    )
    .max(LIMITS.complianceItems),
  risk_a1_not_attained: z.enum(["none", "risk", "not_verifiable"]),
});

export const WordCounts = z.strictObject({
  original: z.int().min(0),
  corrected: z.int().min(0).nullable(),
  improved: z.int().min(0).nullable(),
  /** Tâche 3: contagem de cada parte do original. */
  original_parts: z.tuple([z.int().min(0), z.int().min(0)]).nullable(),
});

export const Criterion = z.strictObject({
  dimension: z.enum(["linguistique", "pragmatique", "sociolinguistique"]),
  cefr: CefrLevel.nullable(),
  summary: ShortText,
  evidence: z.array(ShortText).max(LIMITS.evidenceItems),
});

export const Section = z.strictObject({
  id: SectionId,
  /** Markdown seguro; `original` pode ser nulo: a interface renderiza o texto original com os erros. */
  content_md: z.string().max(LIMITS.sectionChars).nullable(),
});

/** Texto literal (corrigido ou aprimorado) com marcações separadas do conteúdo. */
export const MarkedText = z
  .strictObject({
    text: nonBlank(LIMITS.originalTextChars),
    highlights: z.array(Span).max(LIMITS.errors),
  })
  .superRefine((m, ctx) => {
    m.highlights.forEach((h, i) => {
      if (h.end > m.text.length) {
        ctx.addIssue({
          code: "custom",
          message: "destaque além do fim do texto",
          path: ["highlights", i],
        });
      }
    });
  });

export const IdentifiedError = z.strictObject({
  category_code: ErrorCategory,
  /** Sugestão estilística não conta como erro (PRD §6.1). */
  kind: z.enum(["error", "style"]),
  span: Span,
  /** Trecho exato do texto original em `span` (conferido). */
  original: z.string().min(1).max(LIMITS.shortTextChars),
  correction: z.string().max(LIMITS.shortTextChars).nullable(),
  explanation: ShortText,
  rule_reference: z.string().max(200).nullable(),
  secondary_tags: z.array(ErrorCategory).max(5),
});

export const Reference = z.strictObject({
  id: Slug,
  document: z.string().min(1).max(200),
  locator: z.string().max(200).nullable(),
  kind: z.enum(["official_rule", "pedagogical_heuristic"]),
  /** Consultada nesta avaliação ou aplicada a partir da baseline metodológica. */
  source: z.enum(["consulted", "baseline"]),
});

export const SourceDocument = z.strictObject({
  title: z.string().max(200).nullable(),
  text: nonBlank(LIMITS.sourceDocumentChars),
});

export const AssessmentInput = z.strictObject({
  prompt_text: nonBlank(LIMITS.promptTextChars).nullable(),
  /** Enunciado fornecido pelo candidato ou original preparado para treino (nunca oficial copiado). */
  prompt_origin: z.enum(["user_provided", "original_training"]),
  source_documents: z.array(SourceDocument).max(2),
  original_text: nonBlank(LIMITS.originalTextChars),
  /** Tâche 3: as duas partes, em ordem, sem sobreposição. */
  part_boundaries: z.tuple([Span, Span]).nullable(),
});

/** Como a avaliação se liga ao histórico (ARCHITECTURE §3.2 do PRD, §5.2). */
export const AssessmentLink = z.discriminatedUnion("kind", [
  /** Exercício novo: cria produção, versão 1 e avaliação. */
  z.strictObject({ kind: z.literal("new") }),
  /** Texto revisado: nova versão imutável da mesma produção, filha de `parent_version_id`. */
  z.strictObject({
    kind: z.literal("revision"),
    production_id: z.uuid(),
    parent_version_id: z.uuid(),
  }),
  /** Nova avaliação do mesmo texto de uma versão existente (o texto precisa ser idêntico). */
  z.strictObject({ kind: z.literal("reevaluation"), version_id: z.uuid() }),
]);
export type AssessmentLink = z.infer<typeof AssessmentLink>;

export const AssessmentBody = z.strictObject({
  status: z.enum(["complete", "partial"]),
  estimate: TaskEstimate,
  compliance: Compliance,
  word_counts: WordCounts,
  criteria: z.array(Criterion).max(3),
  sections: z.array(Section).max(SECTION_IDS.length),
  corrected: MarkedText.nullable(),
  improved: MarkedText.nullable(),
  errors: z.array(IdentifiedError).max(LIMITS.errors),
  references: z.array(Reference).max(LIMITS.references),
  /** Rótulo declarado pelo modelo; não é autoritativo (ADR-16). */
  model_label: z.string().max(100).nullable(),
});

export const SaveAssessmentPayload = z
  .strictObject({
    schema_version: SchemaVersion,
    plugin_version: SemVer,
    methodology_version: SemVer,
    request_id: RequestId,
    mode: AssessmentMode,
    task_type: TaskType,
    link: AssessmentLink,
    input: AssessmentInput,
    assessment: AssessmentBody,
  })
  .superRefine((p, ctx) => {
    const { input, assessment: a } = p;
    const text = input.original_text;

    if (p.task_type !== 3) {
      if (input.source_documents.length > 0) {
        ctx.addIssue({
          code: "custom",
          message: "só a Tâche 3 tem documentos",
          path: ["input", "source_documents"],
        });
      }
      if (input.part_boundaries !== null) {
        ctx.addIssue({
          code: "custom",
          message: "só a Tâche 3 tem partes",
          path: ["input", "part_boundaries"],
        });
      }
      if (a.word_counts.original_parts !== null) {
        ctx.addIssue({
          code: "custom",
          message: "só a Tâche 3 conta partes",
          path: ["assessment", "word_counts", "original_parts"],
        });
      }
    }
    if (input.part_boundaries !== null) {
      const [first, second] = input.part_boundaries;
      if (first.end > second.start || second.end > text.length) {
        ctx.addIssue({
          code: "custom",
          message: "partes fora de ordem, sobrepostas ou além do texto",
          path: ["input", "part_boundaries"],
        });
      }
    }

    a.errors.forEach((e, i) => {
      if (e.span.end > text.length || text.slice(e.span.start, e.span.end) !== e.original) {
        ctx.addIssue({
          code: "custom",
          message: "trecho não corresponde ao texto original (índices UTF-16, fim exclusivo)",
          path: ["assessment", "errors", i, "span"],
        });
      }
    });

    const sectionIds = a.sections.map((s) => s.id);
    if (new Set(sectionIds).size !== sectionIds.length) {
      ctx.addIssue({ code: "custom", message: "seção repetida", path: ["assessment", "sections"] });
    }
    a.sections.forEach((s, i) => {
      if (s.id !== "original" && (s.content_md === null || s.content_md.trim() === "")) {
        ctx.addIssue({
          code: "custom",
          message: "só a seção original pode vir sem conteúdo",
          path: ["assessment", "sections", i, "content_md"],
        });
      }
    });
    const dimensions = a.criteria.map((c) => c.dimension);
    if (new Set(dimensions).size !== dimensions.length) {
      ctx.addIssue({
        code: "custom",
        message: "dimensão repetida",
        path: ["assessment", "criteria"],
      });
    }

    if (a.status === "complete") {
      const missing = SECTION_IDS.filter((id) => !sectionIds.includes(id));
      if (missing.length > 0) {
        ctx.addIssue({
          code: "custom",
          message: `avaliação completa sem as seções: ${missing.join(", ")}`,
          path: ["assessment", "sections"],
        });
      }
      if (dimensions.length !== 3) {
        ctx.addIssue({
          code: "custom",
          message: "avaliação completa exige as três dimensões FEI",
          path: ["assessment", "criteria"],
        });
      }
      if (a.corrected === null || a.improved === null) {
        ctx.addIssue({
          code: "custom",
          message: "avaliação completa exige texto corrigido e exemplo aprimorado",
          path: ["assessment"],
        });
      }
    } else if (a.estimate.limitations.length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "avaliação parcial exige limitações justificadas",
        path: ["assessment", "estimate", "limitations"],
      });
    }
    if (a.corrected !== null && a.word_counts.corrected === null) {
      ctx.addIssue({
        code: "custom",
        message: "falta a contagem do texto corrigido",
        path: ["assessment", "word_counts", "corrected"],
      });
    }
    if (a.improved !== null && a.word_counts.improved === null) {
      ctx.addIssue({
        code: "custom",
        message: "falta a contagem do exemplo aprimorado",
        path: ["assessment", "word_counts", "improved"],
      });
    }
  });
export type SaveAssessmentPayload = z.infer<typeof SaveAssessmentPayload>;
