import { describe, expect, it } from "vitest";
import { COMPLIANCE_CODES, highlightSegments, originalSegments, SECTIONS } from "./sections.ts";

describe("sete seções", () => {
  it("ordem e títulos do PRD §5.3", () => {
    expect(SECTIONS.map((s) => s.id)).toEqual([
      "original",
      "corrected",
      "evaluation",
      "error_analysis",
      "suggestions",
      "improved",
      "observations",
    ]);
    expect(SECTIONS.map((s) => s.order)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(SECTIONS[0]?.title).toBe("📝 Texte original");
  });

  it("códigos de conformidade de extensão batem com a contagem", () => {
    expect(Object.keys(COMPLIANCE_CODES)).toEqual(
      expect.arrayContaining(["word_count_total", "word_count_part_1", "word_count_part_2"]),
    );
  });
});

describe("destaques (índices UTF-16)", () => {
  const text = "Je suis allé 🚦 au marché important.";

  it("preserva o texto inteiro na concatenação", () => {
    const segs = highlightSegments(text, [
      { start: 3, end: 7 },
      { start: 13, end: 15 },
    ]);
    expect(segs.map((s) => s.text).join("")).toBe(text);
    expect(segs.filter((s) => s.mark !== null).map((s) => s.text)).toEqual(["suis", "🚦"]);
  });

  it("ignora sobreposição e trecho fora do texto", () => {
    const segs = highlightSegments(text, [
      { start: 0, end: 7 },
      { start: 3, end: 12 },
      { start: 30, end: 99 },
    ]);
    expect(segs.filter((s) => s.mark !== null)).toEqual([{ text: "Je suis", mark: 0, start: 0 }]);
    expect(segs.map((s) => s.text).join("")).toBe(text);
  });

  it("seção 1 destaca só erros efetivos, não sugestões de estilo (PED-06)", () => {
    const start = text.indexOf("important");
    const segs = originalSegments(text, [
      { kind: "style", span: { start: 3, end: 7 } },
      { kind: "error", span: { start, end: start + 9 } },
    ]);
    expect(segs.filter((s) => s.mark !== null)).toEqual([{ text: "important", mark: 1, start }]);
  });
});
