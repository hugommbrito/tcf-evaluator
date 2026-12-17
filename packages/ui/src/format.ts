/**
 * Rótulos e formatação em português (PRD §10: interface PT-BR, códigos estáveis traduzíveis).
 * Notas são estimativas pedagógicas: o texto nunca as apresenta como resultado oficial.
 */
type ScoreLike = {
  score: number | null;
  score_range: { min: number; max: number } | null;
  nclc?: number | null;
  nclc_range?: { min: number; max: number } | null;
};

export const TASK_LABEL: Record<number, string> = { 1: "Tâche 1", 2: "Tâche 2", 3: "Tâche 3" };

export const CEFR_LABEL: Record<string, string> = {
  A1_non_atteint: "A1 non atteint",
  A1: "A1",
  A2: "A2",
  B1: "B1",
  B2: "B2",
  C1: "C1",
  C2: "C2",
  unknown: "não determinado",
};

export const CATEGORY_LABEL: Record<string, string> = {
  spelling: "Ortografia e acentuação",
  grammar_agreement: "Gramática e concordância",
  verb_tense_mood: "Conjugação, tempo e modo",
  preposition: "Preposição",
  pronoun: "Pronome",
  syntax: "Sintaxe",
  lexicon: "Léxico",
  cohesion: "Coesão e conectores",
  register: "Registro",
  other: "Outros",
};

export const STATUS_LABEL: Record<string, string> = {
  complete: "completa",
  partial: "parcial",
  indeterminate: "indeterminada",
};

export const SOURCE_LABEL: Record<string, string> = {
  mcp: "ChatGPT",
  manual_import: "importação manual",
};

/** "12/20", "10–12/20" ou "indeterminada" — faixa nunca vira ponto médio. */
export function scoreText(s: ScoreLike): string {
  if (s.score !== null) return `${s.score}/20`;
  if (s.score_range) return `${s.score_range.min}–${s.score_range.max}/20`;
  return "indeterminada";
}

export function nclcText(
  s: ScoreLike,
  kind: "conditional" | "global" = "conditional",
): string | null {
  const suffix = kind === "conditional" ? " (condicional)" : "";
  if (s.nclc != null) return `NCLC ${s.nclc}${suffix}`;
  if (s.nclc_range) return `NCLC ${s.nclc_range.min}–${s.nclc_range.max}${suffix}`;
  return null;
}

export function dateText(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "UTC",
      });
}

export const ESTIMATE_NOTICE =
  "Notas são estimativas pedagógicas de treino, não resultados oficiais do TCF Canada.";
