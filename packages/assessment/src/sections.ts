/**
 * As sete seções do Corrector e os itens de conformidade (COR-04; PRD §5.3; metodologia §3.4 e §6).
 * Fonte única dos títulos e da ordem para a Skill, o widget e o portal.
 */

export const SECTIONS = [
  { id: "original", order: 1, title: "📝 Texte original" },
  { id: "corrected", order: 2, title: "✅ Texte corrigé" },
  { id: "evaluation", order: 3, title: "📊 Évaluation" },
  { id: "error_analysis", order: 4, title: "🔍 Analyse détaillée des erreurs" },
  { id: "suggestions", order: 5, title: "💡 Suggestions d’amélioration" },
  { id: "improved", order: 6, title: "⭐ Exemple amélioré" },
  { id: "observations", order: 7, title: "📌 Observations complémentaires" },
] as const;

export type SectionKey = (typeof SECTIONS)[number]["id"];

/** Bloco final do modo completo (complementa as sete seções de cada tarefa, não as substitui). */
export const GLOBAL_BLOCK_TITLE = "Évaluation globale de l’épreuve";

/**
 * Códigos estáveis dos itens de conformidade (rótulos em português para a interface). Os de extensão
 * vêm da contagem (`count_words`/`checkLength`) e são conferidos na gravação; os demais são o
 * diagnóstico do Corrector, com evidência no `detail`.
 */
export const COMPLIANCE_CODES = {
  word_count_total: "Extensão total",
  word_count_part_1: "Extensão da parte 1 (documentos)",
  word_count_part_2: "Extensão da parte 2 (posição pessoal)",
  word_count_parts: "Partes da Tâche 3 não delimitadas",
  word_count_parts_boundary: "Fronteira entre as partes",
  task_genre: "Tarefa e gênero",
  recipient_register: "Destinatário e registro",
  prompt_requests: "Pedidos explícitos do enunciado",
  topic: "Tema e informações exigidas",
  documents_reformulation: "Comparação e reformulação dos documentos (Tâche 3)",
  personal_position: "Posição pessoal justificada (Tâche 3)",
  copied_sentences: "Frases copiadas do enunciado ou dos documentos",
  memorized_text: "Texto aprendido de cor",
  legibility_paper: "Legibilidade (prova em papel)",
  draft_sheet: "Produção redigida no rascunho",
  task_completeness: "Tarefas realizadas (modo completo)",
  task_order: "Ordem das tarefas (modo completo)",
} as const;

/** Trecho com a posição de início no texto (UTF-16): também serve de chave estável na interface. */
export type Segment = { text: string; mark: number | null; start: number };

/**
 * Divide o texto em trechos para exibir destaques (índices UTF-16, fim exclusivo). `mark` é o índice
 * do destaque na lista recebida. Destaques que se sobrepõem a um anterior são ignorados (nunca
 * duplicam texto); o texto inteiro é preservado na concatenação dos trechos.
 */
export function highlightSegments(
  text: string,
  spans: ReadonlyArray<{ start: number; end: number }>,
): Segment[] {
  const ordered = spans
    .map((span, mark) => ({ ...span, mark }))
    .filter((s) => s.start >= 0 && s.end > s.start && s.end <= text.length)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const segments: Segment[] = [];
  let cursor = 0;
  for (const span of ordered) {
    if (span.start < cursor) continue;
    if (span.start > cursor) {
      segments.push({ text: text.slice(cursor, span.start), mark: null, start: cursor });
    }
    segments.push({ text: text.slice(span.start, span.end), mark: span.mark, start: span.start });
    cursor = span.end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), mark: null, start: cursor });
  return segments;
}

/**
 * Seção 1: o original com destaque só nos erros efetivos (`kind: "error"`); sugestões de estilo não
 * são destacadas (PRD §5.3, PED-06). `mark` aponta para o índice do erro na lista original.
 */
export function originalSegments(
  text: string,
  errors: ReadonlyArray<{ kind: string; span: { start: number; end: number } }>,
): Segment[] {
  const spans = errors.map((e) => (e.kind === "error" ? e.span : { start: -1, end: -1 }));
  return highlightSegments(text, spans);
}
