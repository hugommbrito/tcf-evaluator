/**
 * Fonte de dados dos componentes: o widget implementa com o bridge do host (ferramentas MCP) e o
 * portal com as funções do schema api pela sessão própria. Os componentes não sabem de onde vêm os
 * dados nem guardam credenciais.
 */
import type {
  AssessmentDetail,
  CompareRevisionsInput,
  ErrorPatternsOutput,
  GetErrorPatternsInput,
  GetProgressInput,
  ListAssessmentsInput,
  ListAssessmentsOutput,
  ProgressOutput,
  RevisionsComparison,
} from "@tcf/schemas";

export type UiError = { code: string; message: string };
export type Result<T> = { ok: true; data: T } | { ok: false; error: UiError };

export interface DataSource {
  getProgress(filters: GetProgressInput): Promise<Result<ProgressOutput>>;
  listAssessments(filters: ListAssessmentsInput): Promise<Result<ListAssessmentsOutput>>;
  getAssessment(assessmentId: string): Promise<Result<AssessmentDetail>>;
  compareRevisions(input: CompareRevisionsInput): Promise<Result<RevisionsComparison>>;
  getErrorPatterns(filters: GetErrorPatternsInput): Promise<Result<ErrorPatternsOutput>>;
}
