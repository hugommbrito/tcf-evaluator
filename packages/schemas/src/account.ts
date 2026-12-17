/**
 * Perfil, meta e consentimentos (PRD FR-06/FR-10, ARCHITECTURE §5.1 e §7).
 *
 * Consentimentos são independentes (armazenamento × estatísticas) e históricos (append-only).
 * Conceder exige sessão própria, sem `client_id` (tela de consentimento OAuth ou portal, ADR-19);
 * revogar é aceito também pelo MCP. Quem decide isso é o servidor, não o schema.
 */
import { z } from "zod";
import { Nclc, SemVer } from "./domain.ts";

/**
 * Versão da política de privacidade apresentada ao titular nos consentimentos. Rascunho até a
 * aprovação do proprietário (BE-11, BET-02): nenhum dado real é coletado antes disso.
 */
export const PRIVACY_POLICY_VERSION = "0.1.0";

export const Locale = z.enum(["pt-BR", "fr", "en"]);

export const Profile = z.strictObject({
  locale: Locale,
  /** Meta NCLC de EE; nula = sem meta (não presumir NCLC 7, PRD §3.1). */
  target_nclc: Nclc.nullable(),
  /** Data civil da prova, sem hora. */
  exam_date: z.iso.date().nullable(),
  updated_at: z.iso.datetime({ offset: true }).nullable(),
});
export type Profile = z.infer<typeof Profile>;

/** Atualização parcial: só os campos enviados mudam; `null` remove meta ou data. */
export const UpdateProfileInput = z
  .strictObject({
    locale: Locale.optional(),
    target_nclc: Nclc.nullable().optional(),
    exam_date: z.iso.date().nullable().optional(),
  })
  .refine((p) => Object.keys(p).length > 0, { message: "informe ao menos um campo" });
export type UpdateProfileInput = z.infer<typeof UpdateProfileInput>;

export const ConsentPurpose = z.enum(["storage", "analytics"]);
export type ConsentPurpose = z.infer<typeof ConsentPurpose>;

export const SetConsentInput = z.strictObject({
  purpose: ConsentPurpose,
  granted: z.boolean(),
  /** Versão da política de privacidade apresentada ao titular. */
  policy_version: SemVer,
});
export type SetConsentInput = z.infer<typeof SetConsentInput>;

/** Pelo MCP só se revoga (ADR-19); a versão da política é a vigente no servidor. */
export const RevokeConsentInput = z.strictObject({ purpose: ConsentPurpose });

/** Estado vigente; sem decisão registrada = não concedido. */
export const ConsentState = z.strictObject({
  purpose: ConsentPurpose,
  granted: z.boolean(),
  policy_version: SemVer.nullable(),
  recorded_at: z.iso.datetime({ offset: true }).nullable(),
});
export type ConsentState = z.infer<typeof ConsentState>;

export const ProfileView = z.strictObject({
  profile: Profile,
  consents: z.array(ConsentState).length(2),
});
export type ProfileView = z.infer<typeof ProfileView>;
