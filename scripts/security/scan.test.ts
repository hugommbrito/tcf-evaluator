import { describe, expect, it } from "vitest";
import { addedLinesByFile, MIN_SECRET_LENGTH, scanText, sensitiveValues } from "./scan.ts";

// Credenciais falsas montadas em tempo de execução: o arquivo-fonte não contém nada com formato de
// segredo real (o push protection do GitHub barraria o push).
const fake = {
  jwt: ["eyJ", "a".repeat(20), ".eyJ", "b".repeat(20), ".", "c".repeat(20)].join(""),
  supabaseSecret: `sb_${"secret_"}${"x".repeat(24)}`,
  supabasePublishable: `sb_${"publishable_"}${"y".repeat(24)}`,
  supabaseToken: `sbp_${"0".repeat(40)}`,
  projectUrl: `https://${"q".repeat(20)}.supabase.co/functions/v1/mcp`,
  googleSecret: `GOCSPX-${"z".repeat(28)}`,
  privateKey: ["-----BEGIN ", "PRIVATE KEY-----"].join(""),
};

describe("sensitiveValues", () => {
  it("ignora nomes públicos por desenho e valores curtos", () => {
    const values = sensitiveValues([
      ["POC_USER_A_EMAIL", "poc-user-a@example.com"],
      ["SUPABASE_DB_PASSWORD", "senha-longa-de-teste"],
      ["CURTA", "x".repeat(MIN_SECRET_LENGTH - 1)],
    ]);
    expect(values.map(([name]) => name)).toEqual(["SUPABASE_DB_PASSWORD"]);
  });
});

describe("scanText", () => {
  const values = sensitiveValues([["SUPABASE_DB_PASSWORD", "senha-longa-de-teste"]]);

  it("acha valor do .env.local e cita só o nome", () => {
    const findings = scanText("conexão: senha-longa-de-teste", "a.ts", values);
    expect(findings).toEqual([{ location: "a.ts", kind: "env", name: "SUPABASE_DB_PASSWORD" }]);
    expect(JSON.stringify(findings)).not.toContain("senha-longa-de-teste");
  });

  it.each(Object.entries(fake))("acha o padrão genérico: %s", (_label, secret) => {
    const findings = scanText(`const x = "${secret}";`, "b.ts", []);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.kind).toBe("pattern");
  });

  it("não acusa texto comum, e-mail sintético nem a URL do portal da PoC", () => {
    const text = [
      "Use o usuário poc-user-a@example.com.",
      "Portal: https://tcf-poc-web.vercel.app",
      "Prefixo citado sem valor: sb_secret_ e eyJhbGciOi",
      "Documentação: https://supabase.com/docs",
    ].join("\n");
    expect(scanText(text, "c.md", values)).toEqual([]);
  });
});

describe("addedLinesByFile", () => {
  it("junta só as linhas acrescentadas, por arquivo", () => {
    const diff = [
      "diff --git a/x.ts b/x.ts",
      "--- a/x.ts",
      "+++ b/x.ts",
      "@@ -1 +1 @@",
      "-removida senha-antiga",
      "+nova linha",
      "diff --git a/apagado.ts b/apagado.ts",
      "--- a/apagado.ts",
      "+++ /dev/null",
      "-conteúdo apagado",
      "diff --git a/y.md b/y.md",
      "--- /dev/null",
      "+++ b/y.md",
      "+primeira",
      "+segunda",
    ].join("\n");
    const files = addedLinesByFile(diff);
    expect([...files.keys()]).toEqual(["x.ts", "y.md"]);
    expect(files.get("x.ts")).toBe("nova linha\n");
    expect(files.get("y.md")).toBe("primeira\nsegunda\n");
  });
});

describe("modo bundle", () => {
  it("permite URL do projeto (com o ref) e chave publicável, mas não a chave secreta", async () => {
    const { PUBLIC_IN_BUNDLE_NAMES, PUBLIC_IN_BUNDLE_PATTERNS } = await import("./scan.ts");
    const values = sensitiveValues(
      [
        ["VITE_SUPABASE_URL", "https://exemplo-local.invalid"],
        ["SUPABASE_PROJECT_REF", "exemplo-local"],
        ["SUPABASE_SECRET_KEY", "segredo-de-teste-longo"],
      ],
      PUBLIC_IN_BUNDLE_NAMES,
    );
    const text = `${fake.projectUrl} ${fake.supabasePublishable} https://exemplo-local.invalid`;
    expect(scanText(text, "dist/app.js", values, PUBLIC_IN_BUNDLE_PATTERNS)).toEqual([]);
    const leaked = scanText(
      `${text} segredo-de-teste-longo ${fake.supabaseSecret}`,
      "dist/app.js",
      values,
      PUBLIC_IN_BUNDLE_PATTERNS,
    );
    expect(leaked.map((f) => f.name).sort()).toEqual([
      "SUPABASE_SECRET_KEY",
      "chave secreta do Supabase",
    ]);
  });
});
