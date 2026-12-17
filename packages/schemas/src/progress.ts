/**
 * Séries de progresso (`get_progress`, TRK-02; PRD §6.1–§6.2). Tarefas e EE global em séries
 * separadas; ponto sem nota nem faixa é lacuna (`indeterminate`), nunca zero.
 */
import { z } from "zod";
import {
  AssessmentMode,
  CefrLevel,
  Nclc,
  NclcRange,
  Score20,
  ScoreRange,
  SemVer,
  TaskType,
} from "./domain.ts";
import { SourceKind } from "./queries.ts";

/** first: primeira avaliação de cada produção (padrão); latest: última versão; all: todas. */
export const VersionsPolicy = z.enum(["first", "latest", "all"]);
export type VersionsPolicy = z.infer<typeof VersionsPolicy>;

export const GetProgressInput = z.strictObject({
  task_type: TaskType.optional(),
  mode: AssessmentMode.optional(),
  methodology_version: SemVer.optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  versions: VersionsPolicy.optional(),
});
export type GetProgressInput = z.infer<typeof GetProgressInput>;

const estimatePoint = {
  created_at: z.iso.datetime({ offset: true }),
  score: Score20.nullable(),
  score_range: ScoreRange.nullable(),
  cefr: CefrLevel.nullable(),
  nclc: Nclc.nullable(),
  nclc_range: NclcRange.nullable(),
  indeterminate: z.boolean(),
  methodology_version: SemVer,
  source_kind: SourceKind,
};

export const TaskPoint = z.strictObject({
  assessment_id: z.uuid(),
  production_id: z.uuid(),
  version_no: z.int().min(1),
  mode: AssessmentMode,
  status: z.enum(["complete", "partial"]),
  ...estimatePoint,
});
export type TaskPoint = z.infer<typeof TaskPoint>;

export const GlobalPoint = z.strictObject({
  exam_assessment_id: z.uuid(),
  session_id: z.uuid(),
  status: z.enum(["complete", "partial", "indeterminate"]),
  ...estimatePoint,
});
export type GlobalPoint = z.infer<typeof GlobalPoint>;

const seriesBase = {
  count: z.int().min(0),
  scored_count: z.int().min(0),
  truncated: z.boolean(),
};

export const TaskSeries = z.strictObject({
  task_type: TaskType,
  points: z.array(TaskPoint).max(200),
  ...seriesBase,
});
export type TaskSeries = z.infer<typeof TaskSeries>;

export const GlobalSeries = z.strictObject({
  points: z.array(GlobalPoint).max(200),
  ...seriesBase,
});

export const ProgressOutput = z.strictObject({
  versions: VersionsPolicy,
  task_series: z.array(TaskSeries).max(3),
  global_series: GlobalSeries,
  methodology_versions: z.array(SemVer),
});
export type ProgressOutput = z.infer<typeof ProgressOutput>;
