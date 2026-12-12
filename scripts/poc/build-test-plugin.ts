/**
 * POC-09 — monta o pacote de TESTE do plugin (identidade separada do produto: tcf-poc-test).
 * 1. copia plugins/tcf-poc-test/ para private/plugins/tcf-poc-test/, preenchendo {{MCP_URL}};
 * 2. aplica as regras da tabela de erros de submissão da OpenAI (limites da submissão final);
 * 3. gera o ZIP (uma única pasta raiz) e confere limites de tamanho/entradas e segredos.
 * Saída fora do Git (private/). Uso: node scripts/poc/build-test-plugin.ts
 */
import { execFileSync } from "node:child_process";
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
import { env, loadEnv, ROOT, reporter, SECRET_ENV_NAMES } from "./lib.ts";

loadEnv();
const r = reporter();
const NAME = "tcf-poc-test";
const SRC = join(ROOT, "plugins", NAME);
const OUT_DIR = join(ROOT, "private", "plugins");
const PKG = join(OUT_DIR, NAME);
const MCP_URL = `${env("SUPABASE_URL")}/functions/v1/mcp`;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

// 1. Cópia com placeholders preenchidos ------------------------------------------------------
rmSync(PKG, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });
cpSync(SRC, PKG, { recursive: true });
for (const file of files(PKG)) {
  if (!/\.(json|md|ya?ml)$/.test(file)) continue;
  const text = readFileSync(file, "utf8");
  if (text.includes("{{MCP_URL}}")) writeFileSync(file, text.replaceAll("{{MCP_URL}}", MCP_URL));
}
r.check(
  "nenhum placeholder sobrando",
  !files(PKG).some((f) => /\{\{[A-Z_]+\}\}/.test(readFileSync(f, "utf8"))),
);

// 2. Manifesto (plugin.json) --------------------------------------------------------------------
type Interface = Record<string, unknown>;
const plugin = JSON.parse(readFileSync(join(PKG, "plugin.json"), "utf8")) as {
  name: string;
  version?: string;
  description?: string;
  author?: { name?: string };
  extensions?: { "com.openai"?: { interface?: Interface } };
};
const ui = plugin.extensions?.["com.openai"]?.interface ?? {};
const len = (v: unknown) => (typeof v === "string" ? v.length : -1);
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

r.check(
  "name: kebab-case ASCII, até 64",
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(plugin.name) && plugin.name.length <= 64,
  plugin.name,
);
r.check("version semver", /^\d+\.\d+\.\d+(-[\w.]+)?$/.test(plugin.version ?? ""), plugin.version);
r.check(
  "description até 1.024",
  len(plugin.description) > 0 && len(plugin.description) <= 1024,
  `${len(plugin.description)}`,
);
r.check("author.name presente", Boolean(plugin.author?.name));
r.check(
  "displayName até 30 (submissão final)",
  len(ui["displayName"]) > 0 && len(ui["displayName"]) <= 30,
  `${len(ui["displayName"])}`,
);
r.check(
  "shortDescription até 30 (submissão final)",
  len(ui["shortDescription"]) > 0 && len(ui["shortDescription"]) <= 30,
  `${len(ui["shortDescription"])}`,
);
r.check(
  "longDescription até 4.000",
  len(ui["longDescription"]) > 0 && len(ui["longDescription"]) <= 4000,
  `${len(ui["longDescription"])}`,
);
r.check(
  "developerName até 80 (submissão final)",
  len(ui["developerName"]) > 0 && len(ui["developerName"]) <= 80,
  `${len(ui["developerName"])}`,
);
r.check(
  "category da lista oficial",
  CATEGORIES.includes(String(ui["category"])),
  String(ui["category"]),
);
for (const field of ["logo", "composerIcon"]) {
  const path = String(ui[field] ?? "");
  const svg = path.endsWith(".svg") ? readFileSync(join(PKG, path), "utf8") : "";
  const [, w, h] = svg.match(/width="(\d+)"\s+height="(\d+)"/) ?? [];
  r.check(
    `${field}: ./ relativo, existe, imagem quadrada ≥ 48 px`,
    path.startsWith("./") && existsSync(join(PKG, path)) && w === h && Number(w) >= 48,
    `${path} ${w}×${h}`,
  );
}

// 3. MCP (mcp.json) ---------------------------------------------------------------------------------
const mcp = JSON.parse(readFileSync(join(PKG, "mcp.json"), "utf8")) as {
  mcpServers: Record<
    string,
    {
      type: string;
      url: string;
      extensions?: Record<string, { auth?: { type?: string; client?: { mode?: string } } }>;
    }
  >;
};
const servers = Object.entries(mcp.mcpServers);
r.check("exatamente 1 servidor MCP", servers.length === 1);
const [serverName, server] = servers[0] ?? ["", undefined];
r.check(
  "servidor streamable-http em HTTPS terminando em /mcp",
  server?.type === "streamable-http" && /^https:\/\/.+\/mcp$/.test(server.url),
);
const auth = server?.extensions?.["com.openai"]?.auth;
r.check("auth OAuth com cliente DCR", auth?.type === "oauth" && auth.client?.mode === "dcr");

// 4. Skills ------------------------------------------------------------------------------------------
const skillsDir = join(PKG, "skills");
for (const skill of readdirSync(skillsDir)) {
  const dir = join(skillsDir, skill);
  r.check(`skill ${skill}: diretório visível`, !skill.startsWith("."));
  const md = readFileSync(join(dir, "SKILL.md"), "utf8");
  const front = md.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const name = front?.[1]?.match(/^name:\s*(.+)$/m)?.[1]?.trim() ?? "";
  const description = front?.[1]?.match(/^description:\s*(.+)$/m)?.[1]?.trim() ?? "";
  r.check(
    `skill ${skill}: frontmatter com name e description`,
    Boolean(front && name && description),
  );
  r.check(
    `skill ${skill}: description até 1.024`,
    description.length <= 1024,
    `${description.length}`,
  );
  r.check(`skill ${skill}: corpo não vazio`, (front?.[2]?.trim().length ?? 0) > 0);
  r.check(
    `skill ${skill}: identidade plugin:skill até 64`,
    `${plugin.name}:${name}`.length <= 64,
    `${plugin.name}:${name}`,
  );
  for (const ref of md.match(/`(references\/[^`]+)`/g) ?? []) {
    const path = ref.replaceAll("`", "");
    r.check(`skill ${skill}: referência citada existe (${path})`, existsSync(join(dir, path)));
  }
  const yamlPath = join(dir, "agents", "openai.yaml");
  if (existsSync(yamlPath)) {
    const yaml = readFileSync(yamlPath, "utf8");
    r.check(
      `skill ${skill}: openai.yaml com interface.display_name e short_description`,
      /^interface:\n(?:\s{2}.+\n)*?\s{2}display_name: .+$/m.test(yaml) &&
        /^\s{2}short_description: .+$/m.test(yaml),
    );
    r.check(
      `skill ${skill}: policy só com products/allow_implicit_invocation`,
      !/^policy:\n(?:\s{2}(?!products|allow_implicit_invocation)\w+:)/m.test(yaml),
    );
    r.check(
      `skill ${skill}: dependência MCP aponta para o servidor do mcp.json`,
      yaml.includes(`value: "${serverName}"`) && yaml.includes(server?.url ?? "§"),
    );
  }
}

// 5. ZIP ------------------------------------------------------------------------------------------------
const zip = join(OUT_DIR, `${NAME}-${plugin.version}.zip`);
rmSync(zip, { force: true });
execFileSync("zip", ["-X", "-q", "-r", zip, NAME, "-x", "*.DS_Store"], { cwd: OUT_DIR });
const listing = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8" }).trim().split("\n");
const roots = new Set(listing.map((entry) => entry.split("/")[0]));
const size = statSync(zip).size;
r.check("ZIP com uma única pasta raiz", roots.size === 1 && roots.has(NAME), [...roots].join(","));
r.check(
  "ZIP até 100 MB e 5.000 entradas",
  size <= 100 * 1024 * 1024 && listing.length <= 5000,
  `${(size / 1024).toFixed(1)} KiB, ${listing.length} entradas`,
);

const secrets = SECRET_ENV_NAMES.map((n) => process.env[n] ?? "").filter((v) => v.length >= 8);
const leaked = files(PKG).filter((f) => secrets.some((s) => readFileSync(f, "utf8").includes(s)));
r.check(
  "nenhum segredo do .env.local no pacote",
  leaked.length === 0,
  leaked.map((f) => relative(PKG, f)).join(", "),
);

r.info("pacote", relative(ROOT, PKG));
r.info(
  "zip",
  `${relative(ROOT, zip)} (sha256 ${execFileSync("shasum", ["-a", "256", zip], { encoding: "utf8" }).slice(0, 16)}…)`,
);
r.finish();
