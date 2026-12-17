/**
 * Montagem e validação do pacote de TESTE do plugin (E2/E3), no estilo do POC-09: modelos de
 * plugin/test-package + as Skills de plugin/skills, com o endereço do MCP preenchido. Regras da tabela
 * de erros de submissão da OpenAI (limites da submissão final), regras das Skills e de direitos
 * (scripts/plugin/skill-rules.ts), limites do ZIP. Funções sem rede; o CI monta com um endereço falso.
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, relative } from "node:path";
import { rightsIssues, skillIssues } from "./skill-rules.ts";

export const TEST_PACKAGE_NAME = "tcf-writing-coach-test";

const CATEGORIES = [
  "Productivity",
  "Creativity",
  "Developer Tools",
  "Business & Operations",
  "Data & Analytics",
  "Communication",
  "Education & Research",
  "Security",
  "Finance",
  "Healthcare",
  "Travel",
  "Entertainment",
  "Other",
];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

/** Copia modelos e Skills para `out` e preenche {{MCP_URL}}. Devolve a pasta do pacote. */
export function assemblePackage(root: string, outDir: string, mcpUrl: string): string {
  const pkg = join(outDir, TEST_PACKAGE_NAME);
  rmSync(pkg, { recursive: true, force: true });
  mkdirSync(pkg, { recursive: true });
  cpSync(join(root, "plugin/test-package"), pkg, { recursive: true });
  cpSync(join(root, "plugin/skills"), join(pkg, "skills"), { recursive: true });
  for (const file of files(pkg)) {
    if (!/\.(json|md|ya?ml)$/.test(file)) continue;
    const text = readFileSync(file, "utf8");
    if (text.includes("{{MCP_URL}}")) writeFileSync(file, text.replaceAll("{{MCP_URL}}", mcpUrl));
  }
  return pkg;
}

export type Check = { name: string; ok: boolean; detail?: string };

/** Valida o pacote montado. `secrets`: valores que não podem aparecer em nenhum arquivo. */
export function validatePackage(pkg: string, secrets: readonly string[] = []): Check[] {
  const checks: Check[] = [];
  const check = (name: string, ok: boolean, detail?: string) =>
    checks.push({ name, ok, ...(detail ? { detail } : {}) });
  const all = files(pkg);
  check(
    "nenhum placeholder sobrando",
    !all.some((f) => /\{\{[A-Z_]+\}\}/.test(readFileSync(f, "utf8"))),
  );

  const plugin = JSON.parse(readFileSync(join(pkg, "plugin.json"), "utf8")) as Record<string, any>;
  const ui = (plugin["extensions"]?.["com.openai"]?.["interface"] ?? {}) as Record<string, unknown>;
  const len = (v: unknown) => (typeof v === "string" ? v.length : -1);
  check(
    "name: kebab-case ASCII, até 64",
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(plugin["name"]) && plugin["name"].length <= 64,
  );
  check(
    "name diferente do produto (identidade de teste)",
    plugin["name"] !== "tcf-canada-writing-coach",
  );
  check("version semver", /^\d+\.\d+\.\d+(-[\w.]+)?$/.test(plugin["version"] ?? ""));
  check(
    "description até 1.024",
    len(plugin["description"]) > 0 && len(plugin["description"]) <= 1024,
  );
  check("author.name presente", Boolean(plugin["author"]?.["name"]));
  check(
    "displayName até 30",
    len(ui["displayName"]) > 0 && len(ui["displayName"]) <= 30,
    `${len(ui["displayName"])}`,
  );
  check(
    "shortDescription até 30",
    len(ui["shortDescription"]) > 0 && len(ui["shortDescription"]) <= 30,
    `${len(ui["shortDescription"])}`,
  );
  check(
    "longDescription até 4.000",
    len(ui["longDescription"]) > 0 && len(ui["longDescription"]) <= 4000,
  );
  check("developerName até 80", len(ui["developerName"]) > 0 && len(ui["developerName"]) <= 80);
  check("category da lista oficial", CATEGORIES.includes(String(ui["category"])));
  for (const field of ["logo", "composerIcon"]) {
    const path = String(ui[field] ?? "");
    const svg =
      path.endsWith(".svg") && existsSync(join(pkg, path))
        ? readFileSync(join(pkg, path), "utf8")
        : "";
    const [, w, h] = svg.match(/width="(\d+)"\s+height="(\d+)"/) ?? [];
    check(
      `${field}: ./ relativo, existe, quadrado ≥ 48 px`,
      path.startsWith("./") && w === h && Number(w) >= 48,
      `${path} ${w}×${h}`,
    );
  }

  const mcp = JSON.parse(readFileSync(join(pkg, "mcp.json"), "utf8")) as Record<string, any>;
  const servers = Object.entries(mcp["mcpServers"] ?? {}) as Array<[string, Record<string, any>]>;
  check("exatamente 1 servidor MCP", servers.length === 1);
  const [serverName, server] = servers[0] ?? ["", undefined];
  check(
    "servidor streamable-http em HTTPS terminando em /mcp",
    server?.["type"] === "streamable-http" && /^https:\/\/.+\/mcp$/.test(server["url"] ?? ""),
  );
  const auth = server?.["extensions"]?.["com.openai"]?.["auth"];
  check(
    "auth OAuth com cliente DCR e offline_access",
    auth?.["type"] === "oauth" &&
      auth?.["client"]?.["mode"] === "dcr" &&
      (auth?.["defaultScopes"] ?? []).includes("offline_access"),
  );

  const skillsDir = join(pkg, "skills");
  const skills = readdirSync(skillsDir).filter((s) => !s.startsWith("."));
  check(
    "duas Skills: Corrector e Progress Tracker",
    ["tcf-ee-corrector", "tcf-progress-tracker"].every((s) => skills.includes(s)),
  );
  for (const skill of skills) {
    const dir = join(skillsDir, skill);
    const issues = skillIssues(dir);
    check(`skill ${skill}: formato válido`, issues.length === 0, issues.join("; "));
    const rights = files(dir)
      .filter((f) => /\.(md|ya?ml)$/.test(f))
      .flatMap((f) => rightsIssues(readFileSync(f, "utf8"), relative(pkg, f)));
    check(`skill ${skill}: conteúdo redistribuível`, rights.length === 0, rights.join("; "));
    check(
      `skill ${skill}: identidade plugin:skill até 64`,
      `${plugin["name"]}:${skill}`.length <= 64,
    );
    const yaml = readFileSync(join(dir, "agents/openai.yaml"), "utf8");
    check(
      `skill ${skill}: dependência MCP aponta para o servidor do mcp.json`,
      yaml.includes(`value: "${serverName}"`) && yaml.includes(server?.["url"] ?? "§"),
    );
  }

  const bytes = all.reduce((n, f) => n + statSync(f).size, 0);
  check(
    "até 5.000 arquivos e 100 MB",
    all.length <= 5000 && bytes <= 100 * 1024 * 1024,
    `${all.length} arquivos, ${(bytes / 1024).toFixed(1)} KiB`,
  );
  check(
    "nada de PDF, ZIP ou documento oficial no pacote",
    !all.some((f) => /\.(pdf|zip|docx)$/i.test(f)),
  );
  const leaked = all.filter((f) =>
    secrets.some((s) => s.length >= 8 && readFileSync(f, "utf8").includes(s)),
  );
  check(
    "nenhum segredo do .env.local no pacote",
    leaked.length === 0,
    leaked.map((f) => relative(pkg, f)).join(", "),
  );
  return checks;
}
