/**
 * Diff por palavras entre duas versões de um texto (TRK-03, comparação de revisões). Tokens são as
 * palavras e os espaços entre elas, então a concatenação dos trechos refaz cada texto exatamente.
 * LCS clássico; acima de MAX_TOKENS por texto devolve `null` (texto longo demais para o painel).
 */

export type DiffOp = "equal" | "insert" | "delete";
export type DiffPart = { op: DiffOp; text: string };

export const MAX_DIFF_TOKENS = 1500;

function tokens(text: string): string[] {
  return text.split(/(\s+)/u).filter((t) => t.length > 0);
}

export function diffWords(before: string, after: string): DiffPart[] | null {
  const a = tokens(before);
  const b = tokens(after);
  if (a.length > MAX_DIFF_TOKENS || b.length > MAX_DIFF_TOKENS) return null;
  const n = a.length;
  const m = b.length;
  // Tabela de LCS do fim para o começo, numa matriz achatada.
  const width = m + 1;
  const lcs = new Uint16Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i * width + j] =
        a[i] === b[j]
          ? (lcs[(i + 1) * width + j + 1] ?? 0) + 1
          : Math.max(lcs[(i + 1) * width + j] ?? 0, lcs[i * width + j + 1] ?? 0);
    }
  }
  const parts: DiffPart[] = [];
  const push = (op: DiffOp, text: string) => {
    const last = parts.at(-1);
    if (last && last.op === op) last.text += text;
    else parts.push({ op, text });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push("equal", a[i] as string);
      i++;
      j++;
    } else if ((lcs[(i + 1) * width + j] ?? 0) >= (lcs[i * width + j + 1] ?? 0)) {
      push("delete", a[i++] as string);
    } else {
      push("insert", b[j++] as string);
    }
  }
  while (i < n) push("delete", a[i++] as string);
  while (j < m) push("insert", b[j++] as string);
  return parts;
}

/** Refaz o texto anterior (equal + delete) ou o novo (equal + insert) a partir do diff. */
export function applyDiff(parts: readonly DiffPart[], side: "before" | "after"): string {
  return parts
    .filter((p) => p.op === "equal" || p.op === (side === "before" ? "delete" : "insert"))
    .map((p) => p.text)
    .join("");
}
