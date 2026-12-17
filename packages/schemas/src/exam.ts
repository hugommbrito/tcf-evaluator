/**
 * Contrato da avaliação global de uma prova completa (`save_exam_assessment`, ARCHITECTURE §5.1,
 * PRD §5.2). O resultado global congela exatamente as três tarefas consideradas (avaliação salva ou
 * ausência explícita) e nunca é média, soma ou peso das notas por tarefa.
 */
import { z } from "zod";
import { Compliance, GlobalEstimate, Reference } from "./assessment.ts";
import { RequestId } from "./core.ts";
import { LIMITS, nonBlank, SchemaVersion, SemVer, TaskType } from "./domain.ts";

/**
 * Por que uma tarefa não entra no resultado (PED-09): ainda não enviada pelo candidato no treino ×
 * realmente omitida na prova.
 */
export const MissingReason = z.enum(["not_submitted", "omitted"]);

export const ExamItem = z
  .strictObject({
    task_type: TaskType,
    assessment_id: z.uuid().nullable(),
    missing_reason: MissingReason.nullable(),
  })
  .refine((i) => (i.assessment_id === null) !== (i.missing_reason === null), {
    message: "informe a avaliação da tarefa ou o motivo da ausência, nunca os dois",
    path: ["assessment_id"],
  });

export const SaveExamAssessmentPayload = z
  .strictObject({
    schema_version: SchemaVersion,
    plugin_version: SemVer,
    methodology_version: SemVer,
    request_id: RequestId,
    /** Sessão de simulado existente (E4) ou nula: o servidor cria uma sessão não cronometrada. */
    session_id: z.uuid().nullable(),
    items: z.array(ExamItem).length(3),
    status: z.enum(["complete", "partial", "indeterminate"]),
    global_estimate: GlobalEstimate,
    compliance: Compliance,
    summary_md: nonBlank(LIMITS.sectionChars),
    references: z.array(Reference).max(LIMITS.references),
    model_label: z.string().max(100).nullable(),
  })
  .superRefine((p, ctx) => {
    const tasks = p.items.map((i) => i.task_type).sort();
    if (tasks.join(",") !== "1,2,3") {
      ctx.addIssue({
        code: "custom",
        message: "uma linha para cada tarefa: 1, 2 e 3",
        path: ["items"],
      });
    }
    const ids = p.items.flatMap((i) => (i.assessment_id ? [i.assessment_id] : []));
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({
        code: "custom",
        message: "a mesma avaliação em duas tarefas",
        path: ["items"],
      });
    }
    const missing = p.items.some((i) => i.assessment_id === null);
    if (p.status === "complete" && missing) {
      ctx.addIssue({
        code: "custom",
        message: "resultado completo exige as três tarefas avaliadas",
        path: ["status"],
      });
    }
    if (
      p.status === "indeterminate" &&
      (p.global_estimate.score !== null || p.global_estimate.range !== null)
    ) {
      ctx.addIssue({
        code: "custom",
        message: "resultado indeterminado não tem nota nem faixa",
        path: ["global_estimate"],
      });
    }
    // COR-07: tarefa ainda não enviada → global indeterminado; tarefa omitida → risco oficial sinalizado.
    if (p.items.some((i) => i.missing_reason === "not_submitted") && p.status !== "indeterminate") {
      ctx.addIssue({
        code: "custom",
        message:
          "com tarefa ainda não enviada (not_submitted), o resultado global fica indeterminado",
        path: ["status"],
      });
    }
    if (
      p.items.some((i) => i.missing_reason === "omitted") &&
      p.compliance.risk_a1_not_attained !== "risk"
    ) {
      ctx.addIssue({
        code: "custom",
        message: "tarefa omitida (omitted) exige risk_a1_not_attained = risk",
        path: ["compliance", "risk_a1_not_attained"],
      });
    }
    if (p.status !== "complete" && p.global_estimate.limitations.length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "resultado parcial ou indeterminado exige limitações justificadas",
        path: ["global_estimate", "limitations"],
      });
    }
  });
export type SaveExamAssessmentPayload = z.infer<typeof SaveExamAssessmentPayload>;
