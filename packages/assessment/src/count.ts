/**
 * Contagem de palavras do Corrector (COR-02, PRD FR-03, ARCHITECTURE §6.2), conforme a seção 3.2 da
 * metodologia (`plugin/skills/tcf-ee-corrector/references/assessment-methodology.md`).
 *
 * Regra oficial (paráfrase da FEI): uma palavra é um conjunto de sinais entre dois espaços; elisões e
 * compostos com hífen sem espaço interno são uma unidade.
 *
 * Convenção técnica do produto (não é regra da FEI; versão em COUNTING_CONVENTION):
 *   1. separadores: todo espaço Unicode (inclusive inseparável e estreito), tabulação e quebras de
 *      linha (`\n`, `\r\n`, U+2028/2029); repetidos contam como um;
 *   2. caracteres de largura zero (U+200B–U+200D, U+2060, U+FEFF) não separam e são ignorados;
 *   3. conta-se o grupo com pelo menos uma letra ou um algarismo; grupo só de sinais (`:`, `—`, `-`)
 *      é "sinal isolado": não conta, mas é informado;
 *   4. com `markdown: true`, os marcadores de destaque (`**`, `__`, `*`/`_` nas pontas) são retirados
 *      antes de contar: a marcação acrescentada pela correção não conta.
 * Nada aqui altera o texto armazenado: a normalização é só para contar.
 */

export const COUNTING_CONVENTION = "1.0.0";

export type WordCount = {
  /** Palavras pela convenção (grupos com letra ou algarismo). */
  words: number;
  /** Grupos só de sinais, não contados; informados para o diagnóstico de conformidade. */
  isolated_signs: number;
};

export type CountOptions = {
  /** O texto traz marcação Markdown de destaque (ex.: seção 2 com correções em negrito). */
  markdown?: boolean;
};

const ZERO_WIDTH = /[​-‍⁠﻿]/g;
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
const WHITESPACE = /\s+/u;

function stripEmphasis(text: string): string {
  return text
    .replace(/\*\*|__/g, "")
    .replace(/(^|\s)[*_]+(?=\S)/gu, "$1")
    .replace(/(?<=\S)[*_]+(?=\s|$|[.,;:!?…)»])/gu, "");
}

export function countWords(text: string, options: CountOptions = {}): WordCount {
  let source = text.replace(ZERO_WIDTH, "");
  if (options.markdown) source = stripEmphasis(source);
  let words = 0;
  let isolated = 0;
  for (const token of source.split(WHITESPACE)) {
    if (!token) continue;
    if (LETTER_OR_DIGIT.test(token)) words++;
    else isolated++;
  }
  return { words, isolated_signs: isolated };
}

/** Trecho em índices UTF-16 (JavaScript), fim exclusivo — o mesmo contrato dos erros (§6.2). */
export type Span = { start: number; end: number };

export type PartsCount = {
  /** Texto inteiro: o que vale para o limite total. */
  total: WordCount;
  /** Cada parte da Tâche 3 (apresentação dos documentos; posição pessoal). */
  parts: [WordCount, WordCount];
  /** Palavras fora das duas partes (ex.: título comum), contadas só no total. */
  outside_parts: number;
  /** Alguma fronteira cai no meio de uma palavra: as contagens por parte ficam incertas. */
  boundary_splits_word: boolean;
};

/** Espaço na posição (caracteres de largura zero juntam, não separam). */
function isSeparatorAt(text: string, index: number): boolean {
  const char = text[index] ?? "";
  return char === "" || WHITESPACE.test(char);
}

export function countParts(
  text: string,
  boundaries: readonly [Span, Span],
  options: CountOptions = {},
): PartsCount {
  const [first, second] = boundaries;
  for (const span of boundaries) {
    if (span.start < 0 || span.end <= span.start || span.end > text.length) {
      throw new RangeError("parte fora do texto (índices UTF-16, fim exclusivo)");
    }
  }
  if (first.end > second.start) throw new RangeError("partes fora de ordem ou sobrepostas");
  const total = countWords(text, options);
  const parts: [WordCount, WordCount] = [
    countWords(text.slice(first.start, first.end), options),
    countWords(text.slice(second.start, second.end), options),
  ];
  const splits = [first.start, first.end, second.start, second.end].some(
    (b) => b > 0 && b < text.length && !isSeparatorAt(text, b - 1) && !isSeparatorAt(text, b),
  );
  return {
    total,
    parts,
    outside_parts: Math.max(0, total.words - parts[0].words - parts[1].words),
    boundary_splits_word: splits,
  };
}
