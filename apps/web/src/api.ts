/**
 * Chamadas às funções do schema api com a sessão própria do titular (first_party). Respostas
 * validadas pelos contratos compartilhados; erros no formato ToolError (código estável).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ACCOUNT_DELETION_CONFIRMATION,
  type ConsentPurpose,
  ConsentState,
  PRIVACY_POLICY_VERSION,
  ProfileView,
  Receipt,
  type SaveAssessmentPayload,
  type ToolError,
  toolError,
  toolErrorFromDb,
  type UpdateProfileInput,
} from "@tcf/schemas";
import type { ImportOutcome } from "./import.ts";
import type { OnboardingPlan } from "./policy.ts";

export type Result<T> = { ok: true; data: T } | { ok: false; error: ToolError };

/** Forma mínima de um schema Zod (o apps/web não depende do zod diretamente). */
type Schema<T> = { safeParse(value: unknown): { success: true; data: T } | { success: false } };

async function call<T>(
  supabase: SupabaseClient,
  fn: string,
  args: Record<string, unknown>,
  output: Schema<T>,
): Promise<Result<T>> {
  const { data, error } = await supabase.schema("api").rpc(fn, args);
  if (error) return { ok: false, error: toolErrorFromDb(error) };
  const parsed = output.safeParse(data);
  return parsed.success
    ? { ok: true, data: parsed.data }
    : { ok: false, error: toolError("TEMPORARILY_UNAVAILABLE") };
}

export function getProfile(supabase: SupabaseClient): Promise<Result<ProfileView>> {
  return call(supabase, "get_profile", {}, ProfileView);
}

export function updateProfile(
  supabase: SupabaseClient,
  patch: UpdateProfileInput,
): Promise<Result<ProfileView>> {
  return call(supabase, "update_profile", { p_patch: patch }, ProfileView);
}

export function setConsent(
  supabase: SupabaseClient,
  purpose: ConsentPurpose,
  granted: boolean,
): Promise<Result<ConsentState>> {
  return call(
    supabase,
    "set_consent",
    { p_purpose: purpose, p_granted: granted, p_policy_version: PRIVACY_POLICY_VERSION },
    ConsentState,
  );
}

/** Exportação completa do titular (JSON versionado), para guardar antes de excluir. */
export async function exportMyData(supabase: SupabaseClient): Promise<Result<unknown>> {
  const { data, error } = await supabase.schema("api").rpc("export_my_data", {});
  return error ? { ok: false, error: toolErrorFromDb(error) } : { ok: true, data };
}

/** Exclui a conta (só com a sessão própria; o servidor confere). */
export async function deleteAccount(
  supabase: SupabaseClient,
  typed: string,
): Promise<Result<null>> {
  if (typed !== ACCOUNT_DELETION_CONFIRMATION) {
    return {
      ok: false,
      error: toolError("VALIDATION_ERROR", `Digite exatamente: ${ACCOUNT_DELETION_CONFIRMATION}`),
    };
  }
  const { error } = await supabase.schema("api").rpc("delete_account", { p_confirmation: typed });
  return error ? { ok: false, error: toolErrorFromDb(error) } : { ok: true, data: null };
}

/** Grava as decisões do onboarding; para na primeira falha (nada é aprovado sem confirmação). */
export async function applyPlan(
  supabase: SupabaseClient,
  plan: OnboardingPlan,
): Promise<Result<null>> {
  for (const consent of plan.consents) {
    const r = await setConsent(supabase, consent.purpose, consent.granted);
    if (!r.ok) return r;
  }
  if (plan.profilePatch) {
    const r = await updateProfile(supabase, plan.profilePatch);
    if (!r.ok) return r;
  }
  return { ok: true, data: null };
}

/**
 * Importa registros já validados (TRK-09), um por vez, com a sessão própria: o banco marca a origem
 * `manual_import`; a idempotência por request_id faz a reimportação responder `already_saved`. Para na
 * primeira falha de consentimento (as seguintes falhariam igual) e nunca afirma salvo sem recibo.
 */
export async function importRecords(
  supabase: SupabaseClient,
  payloads: readonly SaveAssessmentPayload[],
): Promise<ImportOutcome[]> {
  const outcomes: ImportOutcome[] = [];
  for (const payload of payloads) {
    const r = await call(supabase, "save_assessment", { p_payload: payload }, Receipt);
    if (r.ok && r.data.operation === "save_assessment") {
      outcomes.push({
        request_id: payload.request_id,
        status: r.data.status,
        assessment_id: r.data.result.assessment_id,
      });
      continue;
    }
    const error = r.ok ? toolError("TEMPORARILY_UNAVAILABLE") : r.error;
    outcomes.push({
      request_id: payload.request_id,
      status: "not_saved",
      code: error.code,
      message: error.message,
    });
    if (error.code === "CONSENT_REQUIRED") break;
  }
  return outcomes;
}
