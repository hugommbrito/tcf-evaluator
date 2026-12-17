/**
 * COR-02 — contagem de palavras e limites (PED-01 a PED-05). Textos sintéticos.
 */
import { describe, expect, it } from "vitest";
import { countParts, countWords } from "./count.ts";
import { checkLength, type LengthItem } from "./limits.ts";

/** N palavras sintéticas separadas por espaço simples. */
const words = (n: number, stem = "mot") =>
  Array.from({ length: n }, (_, i) => `${stem}${i}`).join(" ");
const status = (items: LengthItem[], code: string) => items.find((i) => i.code === code)?.status;

describe("regra oficial: grupos entre espaços", () => {
  it("frase simples", () => expect(countWords("Un long voyage").words).toBe(3));

  it("elisões e hífens sem espaço interno são uma unidade (PED-05)", () => {
    expect(countWords("l'école aujourd'hui peut-être a-t-il arc-en-ciel").words).toBe(5);
    expect(countWords("l’école aujourd’hui").words).toBe(2);
    expect(countWords("C'est-à-dire").words).toBe(1);
  });

  it("vazio e só espaços", () => {
    expect(countWords("")).toEqual({ words: 0, isolated_signs: 0 });
    expect(countWords(" \n\t   ")).toEqual({ words: 0, isolated_signs: 0 });
  });
});

describe("convenção técnica do produto (PED-05)", () => {
  it("espaços Unicode, tabulação e quebras de linha separam; repetidos contam como um", () => {
    expect(countWords("un deux trois\tquatre\ncinq\r\nsix sept   huit").words).toBe(8);
  });

  it("CRLF e LF dão a mesma contagem", () => {
    const lf = "Bonjour Marie,\nJe t'écris pour te donner des nouvelles.\nÀ bientôt,\nPaul";
    expect(countWords(lf.replaceAll("\n", "\r\n"))).toEqual(countWords(lf));
    expect(countWords(lf).words).toBe(12);
  });

  it("sinais isolados não contam, mas são informados", () => {
    // Espaço inseparável antes de ":" (tipografia francesa) faz do ":" um grupo isolado.
    expect(
      countWords("Les marchés sont importants : ils animent le quartier — vraiment !"),
    ).toEqual({
      words: 9,
      isolated_signs: 3,
    });
    expect(countWords("Prix : 20 € - 30 %")).toEqual({ words: 3, isolated_signs: 4 });
  });

  it("caracteres de largura zero não separam e são ignorados", () => {
    expect(countWords("mot​mot").words).toBe(1);
    expect(countWords("﻿Bonjour le monde").words).toBe(3);
  });

  it("emoji e algarismos", () => {
    expect(countWords("J'ai 2 chats 🐱 adorables")).toEqual({ words: 4, isolated_signs: 1 });
  });

  it("marcação de destaque não conta, só com markdown: true", () => {
    const md = "Les marchés sont **importants** pour le *quartier* : __vraiment__ ** .";
    expect(countWords(md, { markdown: true })).toEqual({ words: 8, isolated_signs: 2 });
    expect(countWords("**importants**").words).toBe(1);
    expect(countWords("**", { markdown: true }).words).toBe(0);
  });

  it("não altera o texto recebido", () => {
    const original = "Texte  original : intact";
    const copy = `${original}`;
    countWords(original, { markdown: true });
    expect(original).toBe(copy);
  });
});

describe("limites inclusivos por tarefa", () => {
  it.each([
    [59, "not_compliant"],
    [60, "ok"],
    [120, "ok"],
    [121, "not_compliant"],
  ])("Tâche 1 com %i palavras → %s (PED-01)", (n, expected) => {
    expect(status(checkLength(1, words(n)).items, "word_count_total")).toBe(expected);
  });

  it.each([
    [119, "not_compliant"],
    [120, "ok"],
    [150, "ok"],
    [151, "not_compliant"],
  ])("Tâche 2 com %i palavras → %s (PED-02)", (n, expected) => {
    expect(status(checkLength(2, words(n)).items, "word_count_total")).toBe(expected);
  });

  it("diagnóstico diz abaixo/acima sem zerar nada", () => {
    const item = checkLength(1, words(59)).items[0];
    expect(item?.detail).toMatch(/59 palavras, fora do limite 60–120 \(abaixo\)/);
  });

  it("sinal isolado que mudaria a conformidade vira risco", () => {
    const text = `${words(59)} :`;
    const check = checkLength(1, text);
    expect(check.total).toEqual({ words: 59, isolated_signs: 1 });
    expect(status(check.items, "word_count_total")).toBe("risk");
    expect(status(checkLength(1, `${words(60)} :`).items, "word_count_total")).toBe("ok");
  });
});

describe("Tâche 3: partes e total", () => {
  /** Monta parte 1 + quebra + parte 2 e devolve texto e fronteiras (UTF-16). */
  function task3(a: number, b: number, title = "") {
    const head = title ? `${title}\n\n` : "";
    const p1 = words(a, "doc");
    const p2 = words(b, "avis");
    const text = `${head}${p1}\n\n${p2}`;
    const s1 = head.length;
    const s2 = s1 + p1.length + 2;
    return {
      text,
      bounds: [
        { start: s1, end: s1 + p1.length },
        { start: s2, end: s2 + p2.length },
      ] as const,
    };
  }

  it("total 140 com partes 39/101: parte fora do limite mesmo com total válido (PED-03)", () => {
    const { text, bounds } = task3(39, 101);
    const check = checkLength(3, text, bounds);
    expect(check.total.words).toBe(140);
    expect(status(check.items, "word_count_total")).toBe("ok");
    expect(status(check.items, "word_count_part_1")).toBe("not_compliant");
    expect(status(check.items, "word_count_part_2")).toBe("ok");
  });

  it.each([
    [40, 80, 120],
    [60, 120, 180],
  ])("partes %i/%i: limites inclusivos e total %i (PED-04)", (a, b, total) => {
    const { text, bounds } = task3(a, b);
    const check = checkLength(3, text, bounds);
    expect(check.total.words).toBe(total);
    expect(check.items.every((i) => i.status === "ok")).toBe(true);
  });

  it("título comum fora das partes entra só no total", () => {
    const { text, bounds } = task3(45, 90, "Le télétravail en question");
    const parts = countParts(text, bounds);
    expect(parts.total.words).toBe(139);
    expect(parts.parts.map((p) => p.words)).toEqual([45, 90]);
    expect(parts.outside_parts).toBe(4);
    expect(parts.boundary_splits_word).toBe(false);
  });

  it("fronteira no meio de uma palavra é sinalizada", () => {
    const { text, bounds } = task3(45, 90);
    const cut = [{ ...bounds[0], end: bounds[0].end - 2 }, bounds[1]] as const;
    const check = checkLength(3, text, cut);
    expect(status(check.items, "word_count_parts_boundary")).toBe("risk");
  });

  it("emoji antes das partes: índices em UTF-16", () => {
    const head = "🌍 Titre\n";
    const p1 = words(40, "doc");
    const p2 = words(80, "avis");
    const text = `${head}${p1} ${p2}`;
    const s2 = head.length + p1.length + 1;
    const parts = countParts(text, [
      { start: head.length, end: head.length + p1.length },
      { start: s2, end: s2 + p2.length },
    ]);
    expect(head.length).toBe(9); // o emoji ocupa duas unidades UTF-16
    expect(parts.parts.map((p) => p.words)).toEqual([40, 80]);
    expect(parts.total).toEqual({ words: 121, isolated_signs: 1 });
  });

  it("sem partes delimitadas: só o total, com aviso", () => {
    const check = checkLength(3, words(150));
    expect(status(check.items, "word_count_parts")).toBe("risk");
    expect(check.parts).toBeNull();
  });

  it("partes inválidas e partes fora da Tâche 3 são recusadas", () => {
    const text = words(10);
    expect(() =>
      countParts(text, [
        { start: 0, end: 5 },
        { start: 3, end: 8 },
      ]),
    ).toThrow(RangeError);
    expect(() =>
      countParts(text, [
        { start: 0, end: 5 },
        { start: 6, end: 999 },
      ]),
    ).toThrow(RangeError);
    expect(() =>
      checkLength(1, text, [
        { start: 0, end: 2 },
        { start: 3, end: 5 },
      ]),
    ).toThrow(RangeError);
  });
});
