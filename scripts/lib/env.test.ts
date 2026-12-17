import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { readEnvFileEntries } from "./env.ts";

const dir = mkdtempSync(join(tmpdir(), "tcf-env-test-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("readEnvFileEntries", () => {
  it("lê pares, ignora comentários e vazios, tira aspas, aceita export e CRLF", () => {
    const file = join(dir, "sintetico.env");
    writeFileSync(
      file,
      [
        "# comentário",
        "",
        "SIMPLES=valor-simples",
        'ASPAS="valor entre aspas"',
        "export EXPORTADA=valor-exportado",
        "VAZIA=",
        "  ESPACOS = com espaços  ",
      ].join("\r\n"),
    );
    expect(readEnvFileEntries(file)).toEqual([
      ["SIMPLES", "valor-simples"],
      ["ASPAS", "valor entre aspas"],
      ["EXPORTADA", "valor-exportado"],
      ["ESPACOS", "com espaços"],
    ]);
  });

  it("devolve lista vazia sem arquivo (ex.: CI)", () => {
    expect(readEnvFileEntries(join(dir, "nao-existe.env"))).toEqual([]);
  });
});
