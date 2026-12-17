/**
 * Pacote de teste montado com um endereço falso: os modelos e as Skills passam nas regras de submissão,
 * de Skill e de direitos; um segredo plantado e um placeholder esquecido são pegos.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { ROOT } from "../lib/env.ts";
import { assemblePackage, TEST_PACKAGE_NAME, validatePackage } from "./package-rules.ts";

const out = mkdtempSync(join(tmpdir(), "tcf-pkg-"));
afterAll(() => rmSync(out, { recursive: true, force: true }));

describe("pacote de teste do plugin", () => {
  const pkg = assemblePackage(ROOT, out, "https://exemplo-de-teste.invalid/functions/v1/mcp");

  it("passa em todas as regras", () => {
    const failed = validatePackage(pkg).filter((c) => !c.ok);
    expect(failed).toEqual([]);
  });

  it("identidade separada do produto e as duas Skills", () => {
    const checks = validatePackage(pkg);
    expect(checks.find((c) => c.name.startsWith("name diferente do produto"))?.ok).toBe(true);
    expect(checks.find((c) => c.name.startsWith("duas Skills"))?.ok).toBe(true);
    expect(pkg.endsWith(TEST_PACKAGE_NAME)).toBe(true);
  });

  it("pega segredo plantado e placeholder esquecido", () => {
    writeFileSync(
      join(pkg, "skills/tcf-progress-tracker/references/extra.md"),
      "token: segredo-plantado-123 {{OUTRO}}",
    );
    const failed = validatePackage(pkg, ["segredo-plantado-123"])
      .filter((c) => !c.ok)
      .map((c) => c.name);
    expect(failed).toEqual(
      expect.arrayContaining([
        "nenhum placeholder sobrando",
        "nenhum segredo do .env.local no pacote",
      ]),
    );
  });
});
