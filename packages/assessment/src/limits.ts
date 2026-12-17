/**
 * Extensão exigida por tarefa (metodologia §3.1; manual da FEI, versão R, pp. 19–20; partes da
 * Tâche 3 conforme o exemplo oficial de prova, em paráfrase) e diagnóstico de conformidade da
 * contagem (COR-02, PED-01 a PED-04). Limites inclusivos.
 *
 * O diagnóstico é só sobre extensão: não zera nada, não desconta e não decide « A1 non atteint »
 * (possibilidade oficial, não automatismo — metodologia §3.3). Quando contar os sinais isolados
 * mudaria o resultado, o item sai como `risk`, com a explicação.
 */
import {
  COUNTING_CONVENTION,
  type CountOptions,
  countParts,
  countWords,
  type Span,
  type WordCount,
} from "./count.ts";

export type Range = { min: number; max: number };
export type TaskType = 1 | 2 | 3;

export const TASK_LIMITS: Readonly<Record<TaskType, Range>> = {
  1: { min: 60, max: 120 },
  2: { min: 120, max: 150 },
  3: { min: 120, max: 180 },
};

/** Tâche 3: apresentação dos dois pontos de vista; posição pessoal. */
export const TASK3_PART_LIMITS: readonly [Range, Range] = [
  { min: 40, max: 60 },
  { min: 80, max: 120 },
];

export type LengthStatus = "ok" | "risk" | "not_compliant";

/** Mesmo formato dos itens de conformidade do contrato (packages/schemas `Compliance`). */
export type LengthItem = { code: string; status: LengthStatus; detail: string };

const within = (n: number, r: Range) => n >= r.min && n <= r.max;

function judge(code: string, label: string, count: WordCount, range: Range): LengthItem {
  const inside = within(count.words, range);
  const withSigns = within(count.words + count.isolated_signs, range);
  const limits = `${range.min}–${range.max}`;
  if (count.isolated_signs > 0 && inside !== withSigns) {
    return {
      code,
      status: "risk",
      detail: `${label}: ${count.words} palavras (limite ${limits}); com os ${count.isolated_signs} sinais isolados seriam ${count.words + count.isolated_signs}, o que mudaria a conformidade. Convenção do produto: sinais isolados não contam.`,
    };
  }
  return {
    code,
    status: inside ? "ok" : "not_compliant",
    detail: inside
      ? `${label}: ${count.words} palavras, dentro do limite ${limits}.`
      : `${label}: ${count.words} palavras, fora do limite ${limits} (${count.words < range.min ? "abaixo" : "acima"}).`,
  };
}

export type LengthCheck = {
  convention: string;
  total: WordCount;
  parts: [WordCount, WordCount] | null;
  outside_parts: number | null;
  boundary_splits_word: boolean | null;
  items: LengthItem[];
};

/**
 * Conta e confere a extensão de uma produção. Na Tâche 3, com `boundaries`, confere também cada
 * parte; sem elas, só o total, e avisa que as partes não foram verificadas.
 */
export function checkLength(
  task: TaskType,
  text: string,
  boundaries: readonly [Span, Span] | null = null,
  options: CountOptions = {},
): LengthCheck {
  if (task !== 3 && boundaries) throw new RangeError("só a Tâche 3 tem partes");
  const result = boundaries ? countParts(text, boundaries, options) : null;
  const total = result?.total ?? countWords(text, options);
  const items = [judge("word_count_total", "Total", total, TASK_LIMITS[task])];
  if (task === 3) {
    if (result) {
      items.push(
        judge("word_count_part_1", "Parte 1 (documentos)", result.parts[0], TASK3_PART_LIMITS[0]),
      );
      items.push(
        judge(
          "word_count_part_2",
          "Parte 2 (posição pessoal)",
          result.parts[1],
          TASK3_PART_LIMITS[1],
        ),
      );
      if (result.boundary_splits_word) {
        items.push({
          code: "word_count_parts_boundary",
          status: "risk",
          detail:
            "Uma fronteira entre as partes cai no meio de uma palavra: as contagens por parte ficam incertas.",
        });
      }
    } else {
      items.push({
        code: "word_count_parts",
        status: "risk",
        detail:
          "Partes da Tâche 3 não delimitadas: só o total foi conferido; os limites de 40–60 e 80–120 ficam por verificar.",
      });
    }
  }
  return {
    convention: `palavras separadas por espaços (regra da FEI) + convenção do produto ${COUNTING_CONVENTION}`,
    total,
    parts: result?.parts ?? null,
    outside_parts: result?.outside_parts ?? null,
    boundary_splits_word: result?.boundary_splits_word ?? null,
    items,
  };
}
