/**
 * Contrato da ferramenta `count_words` (COR-02): contagem de palavras pela regra da FEI e pela
 * convenção do produto (metodologia §3.2), com o diagnóstico de extensão por tarefa. Só leitura:
 * não grava nada e não recebe titular.
 */
import { z } from "zod";
import { LIMITS, nonBlank, Span, TaskType } from "./domain.ts";

export const CountWordsInput = z
  .strictObject({
    /** Sem tarefa, só conta; com tarefa, confere os limites inclusivos. */
    task_type: TaskType.optional(),
    text: nonBlank(LIMITS.originalTextChars),
    /** Tâche 3: as duas partes em índices UTF-16, fim exclusivo. */
    part_boundaries: z.tuple([Span, Span]).nullable().optional(),
    /** O texto traz marcação Markdown de destaque (que não conta). */
    markdown: z.boolean().optional(),
  })
  .superRefine((input, ctx) => {
    const parts = input.part_boundaries;
    if (!parts) return;
    if (input.task_type !== 3) {
      ctx.addIssue({
        code: "custom",
        message: "partes só na Tâche 3 (informe task_type: 3)",
        path: ["part_boundaries"],
      });
    }
    const [first, second] = parts;
    if (first.end > second.start || second.end > input.text.length) {
      ctx.addIssue({
        code: "custom",
        message: "partes fora de ordem, sobrepostas ou além do texto",
        path: ["part_boundaries"],
      });
    }
  });
export type CountWordsInput = z.infer<typeof CountWordsInput>;

export const WordCountResult = z.strictObject({
  words: z.int().min(0),
  isolated_signs: z.int().min(0),
});

export const LengthItemResult = z.strictObject({
  code: z.string().min(1).max(64),
  status: z.enum(["ok", "risk", "not_compliant"]),
  detail: z.string().min(1).max(500),
});

export const CountWordsOutput = z.strictObject({
  convention: z.string().min(1).max(200),
  total: WordCountResult,
  parts: z.tuple([WordCountResult, WordCountResult]).nullable(),
  outside_parts: z.int().min(0).nullable(),
  boundary_splits_word: z.boolean().nullable(),
  items: z.array(LengthItemResult).max(10),
});
export type CountWordsOutput = z.infer<typeof CountWordsOutput>;
