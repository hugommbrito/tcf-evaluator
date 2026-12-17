/**
 * Padrões de erro (`get_error_patterns`, TRK-04; FR-12; PRD §6.1–§6.2). Estilo nunca conta como erro;
 * taxa por 100 palavras só com denominador > 0, sempre com o denominador e a amostra.
 */
import { z } from "zod";
import { ErrorCategory, SemVer, TaskType } from "./domain.ts";
import { VersionsPolicy } from "./progress.ts";

export const GetErrorPatternsInput = z.strictObject({
  task_type: TaskType.optional(),
  methodology_version: SemVer.optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  versions: VersionsPolicy.optional(),
  category: ErrorCategory.optional(),
  examples: z.int().min(0).max(5).optional(),
});
export type GetErrorPatternsInput = z.infer<typeof GetErrorPatternsInput>;

const Rate = z.number().min(0).nullable();

export const ErrorPatternsOutput = z.strictObject({
  versions: VersionsPolicy,
  assessments: z.int().min(0),
  words: z.int().min(0),
  totals: z.strictObject({ errors: z.int().min(0), style: z.int().min(0), per_100_words: Rate }),
  categories: z.array(
    z.strictObject({
      category_code: ErrorCategory,
      errors: z.int().min(0),
      style: z.int().min(0),
      as_secondary: z.int().min(0),
      per_100_words: Rate,
      examples: z.array(
        z.strictObject({
          assessment_id: z.uuid(),
          original: z.string(),
          correction: z.string().nullable(),
          explanation: z.string(),
          assessed_at: z.iso.datetime({ offset: true }),
        }),
      ),
    }),
  ),
  by_month: z.array(
    z.strictObject({
      month: z.string().regex(/^\d{4}-\d{2}$/),
      assessments: z.int().min(0),
      words: z.int().min(0),
      errors: z.int().min(0),
      per_100_words: Rate,
    }),
  ),
});
export type ErrorPatternsOutput = z.infer<typeof ErrorPatternsOutput>;
