import { describe, expect, it } from "vitest";
import { applyDiff, diffWords, MAX_DIFF_TOKENS } from "./diff.ts";

describe("diff por palavras (TRK-03)", () => {
  it("marca só o que mudou e refaz os dois textos exatamente", () => {
    const before = "Les marchés sont important pour le quartier.";
    const after = "Les marchés sont importants pour la vie du quartier.";
    const parts = diffWords(before, after);
    expect(parts).not.toBeNull();
    expect(applyDiff(parts ?? [], "before")).toBe(before);
    expect(applyDiff(parts ?? [], "after")).toBe(after);
    expect(parts?.filter((p) => p.op === "delete").map((p) => p.text.trim())).toEqual([
      "important",
      "le",
    ]);
    const inserted = (parts ?? []).filter((p) => p.op === "insert").map((p) => p.text);
    expect(inserted.join(" ").split(/\s+/).filter(Boolean)).toEqual([
      "importants",
      "la",
      "vie",
      "du",
    ]);
  });

  it("textos iguais: um trecho só; acentos, quebras de linha e emoji preservados", () => {
    const text = "Salut Camille,\n\nÀ bientôt 🚦 !";
    expect(diffWords(text, text)).toEqual([{ op: "equal", text }]);
    expect(applyDiff(diffWords(text, `${text} Merci.`) ?? [], "after")).toBe(`${text} Merci.`);
  });

  it("vazio contra texto", () => {
    expect(diffWords("", "Bonjour")).toEqual([{ op: "insert", text: "Bonjour" }]);
  });

  it("texto longo demais devolve null (sem estourar memória)", () => {
    const long = Array.from({ length: MAX_DIFF_TOKENS }, (_, i) => `m${i}`).join(" ");
    expect(diffWords(long, long)).toBeNull();
  });
});
