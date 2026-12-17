import { describe, expect, it } from "vitest";
import { CountWordsInput } from "./counting.ts";

describe("CountWordsInput", () => {
  it("aceita texto sozinho e Tâche 3 com partes válidas", () => {
    expect(CountWordsInput.safeParse({ text: "un deux" }).success).toBe(true);
    const parts = [
      { start: 0, end: 2 },
      { start: 3, end: 7 },
    ];
    expect(
      CountWordsInput.safeParse({ task_type: 3, text: "un deux", part_boundaries: parts }).success,
    ).toBe(true);
  });

  it("recusa partes sem Tâche 3, partes sobrepostas, texto vazio e campo extra", () => {
    const overlap = [
      { start: 0, end: 4 },
      { start: 3, end: 7 },
    ];
    expect(
      CountWordsInput.safeParse({ task_type: 2, text: "un deux", part_boundaries: overlap })
        .success,
    ).toBe(false);
    expect(
      CountWordsInput.safeParse({ task_type: 3, text: "un deux", part_boundaries: overlap })
        .success,
    ).toBe(false);
    expect(CountWordsInput.safeParse({ text: "   " }).success).toBe(false);
    expect(CountWordsInput.safeParse({ text: "un", user_id: "x" }).success).toBe(false);
  });
});
