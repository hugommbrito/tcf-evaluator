/**
 * Validação automatizada das Skills do repositório (COR-01, TRK-01) e do conteúdo redistribuível
 * (ADR-13, docs/poc-matriz-direitos.md). Funções puras ou de leitura, testadas em skills.test.ts e
 * reaproveitadas pelo montador do pacote de teste.
 *
 * Regras de Skill (formato Agent Skills + tabela de erros de submissão da OpenAI, como no POC-09):
 * frontmatter com `name` (kebab-case, igual à pasta) e `description` (1 a 1.024 caracteres), corpo
 * não vazio, referências citadas existentes, `agents/openai.yaml` com interface e política válidas,
 * nada de PDF, ZIP ou binário dentro da Skill.
 *
 * Regras de direitos: nenhum link para PDF local ou pasta de documentos oficiais; nenhum trecho
 * literal conhecido dos documentos da FEI; extratos literais do CECR (citações em bloco) só com o
 * aviso « © Conseil de l'Europe, 2021 » e até 500 palavras no total; toda fonte citada [ID] aparece
 * na tabela de fontes com endereço https.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";

export type Frontmatter = { name: string; description: string; body: string };

/** Frontmatter YAML simples (chaves de uma linha), como nas Skills deste repositório. */
export function parseSkill(md: string): Frontmatter | null {
  const match = md.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) return null;
  const [, head = "", body = ""] = match;
  const field = (key: string) => {
    const raw = head.match(new RegExp(`^${key}:\\s*(.+)$`, "m"))?.[1]?.trim() ?? "";
    return raw.replace(/^"(.*)"$/, "$1").replace(/^'(.*)'$/, "$1");
  };
  return { name: field("name"), description: field("description"), body };
}

const BINARY_EXTENSIONS = new Set([
  ".pdf",
  ".zip",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".docx",
  ".exe",
]);
const POLICY_KEYS = new Set(["products", "allow_implicit_invocation"]);
/** Teto generoso por Skill no repositório (o limite real do host só aparece no erro, POC-13). */
const MAX_SKILL_BYTES = 512 * 1024;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/** Problemas de formato de uma Skill (pasta com SKILL.md). Lista vazia = válida. */
export function skillIssues(dir: string): string[] {
  const issues: string[] = [];
  const folder = dir.split("/").filter(Boolean).at(-1) ?? "";
  const skillPath = join(dir, "SKILL.md");
  if (!existsSync(skillPath)) return [`${folder}: SKILL.md ausente`];
  const md = readFileSync(skillPath, "utf8");
  const parsed = parseSkill(md);
  if (!parsed) return [`${folder}: SKILL.md sem frontmatter`];

  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(parsed.name) || parsed.name.length > 64) {
    issues.push(`${folder}: name fora do padrão kebab-case (até 64)`);
  }
  if (parsed.name !== folder) issues.push(`${folder}: name diferente da pasta (${parsed.name})`);
  if (parsed.description.length < 1 || parsed.description.length > 1024) {
    issues.push(`${folder}: description precisa de 1 a 1.024 caracteres`);
  }
  if (parsed.body.trim().length === 0) issues.push(`${folder}: corpo vazio`);

  const cited = new Set<string>();
  for (const m of md.matchAll(/\]\(((?:references|agents|assets)\/[^)#\s]+)\)/g))
    cited.add(m[1] ?? "");
  for (const m of md.matchAll(/`((?:references|agents|assets)\/[^`\s]+)`/g)) cited.add(m[1] ?? "");
  for (const path of cited) {
    if (!existsSync(join(dir, path)))
      issues.push(`${folder}: referência citada não existe (${path})`);
  }

  const files = walk(dir);
  let bytes = 0;
  for (const file of files) {
    bytes += statSync(file).size;
    const rel = relative(dir, file);
    if (BINARY_EXTENSIONS.has(extname(file).toLowerCase())) {
      issues.push(`${folder}: arquivo binário ou documento não permitido (${rel})`);
    }
    if (rel.split("/").some((part) => part.startsWith("."))) {
      issues.push(`${folder}: arquivo ou pasta oculta (${rel})`);
    }
    const text = readFileSync(file, "utf8");
    const placeholders = [...text.matchAll(/\{\{([A-Z_]+)\}\}/g)].map((m) => m[1]);
    if (placeholders.some((p) => p !== "MCP_URL")) {
      issues.push(`${folder}: placeholder desconhecido em ${rel}`);
    }
  }
  if (bytes > MAX_SKILL_BYTES) issues.push(`${folder}: Skill grande demais (${bytes} bytes)`);

  const yamlPath = join(dir, "agents", "openai.yaml");
  if (existsSync(yamlPath))
    issues.push(...openaiYamlIssues(readFileSync(yamlPath, "utf8"), folder));
  return issues;
}

/** `agents/openai.yaml`: interface com nome e descrição curta; política só com chaves conhecidas. */
export function openaiYamlIssues(yaml: string, label = "openai.yaml"): string[] {
  const issues: string[] = [];
  const section = (name: string) =>
    yaml.match(new RegExp(`^${name}:\\n((?:[ ]{2}.*\\n?)*)`, "m"))?.[1] ?? null;
  const ui = section("interface");
  if (
    !ui ||
    !/^\s{2}display_name: \S.*$/m.test(ui) ||
    !/^\s{2}short_description: \S.*$/m.test(ui)
  ) {
    issues.push(`${label}: interface precisa de display_name e short_description`);
  }
  const policy = section("policy");
  if (policy) {
    for (const key of policy.matchAll(/^\s{2}([a-z_]+):/gm)) {
      if (!POLICY_KEYS.has(key[1] ?? ""))
        issues.push(`${label}: chave de policy desconhecida (${key[1]})`);
    }
  }
  return issues;
}

export type VerbatimSample = { words: number; sha256: string };

/**
 * Trechos literais característicos dos documentos da FEI que não podem aparecer no conteúdo
 * redistribuível. Guardados só como SHA-256 do texto normalizado (`normalizeForMatch`), para o
 * repositório público não conter os trechos. Amostra: a revisão humana continua necessária.
 */
export const FEI_VERBATIM_SAMPLES: readonly VerbatimSample[] = [
  { words: 4, sha256: "3f52dca8d288ffa9f592d0142b9de3eaa640c297a6bb4791679df41519d35674" },
  { words: 5, sha256: "28afb504cc2d0826c9820edd2b676dcd6eaeaf81e289c93841f852428cf44129" },
  { words: 5, sha256: "709d73b31849b7ba75fb36b49905caa18a932e2aa88a6cd1ed3c4a9100263d35" },
  { words: 7, sha256: "00b6d703bb5315f9d6bf450ec04a52b43ff41b1fca897bbbef929e85c76352bd" },
  { words: 7, sha256: "42a23197c3c4d09237917e0807339ad0e2b7cc3b91e45688166e8912961a46a5" },
  { words: 5, sha256: "ba252b5176472fed190615282e536f76e29eff92d15f64d0f7d120b2cf38f6c9" },
  { words: 7, sha256: "94ba82a48ad7b199783284feb9645dcbead5b15affddfbc4ce9288d464ae5d0e" },
  { words: 5, sha256: "ec9b5a8fe0a92d7e196ca83507bd6e971ec568cb08ba4d20a0906baf42096a30" },
  { words: 8, sha256: "69e0facb2e9f29689217aa30dbb3037c6b1f0c572eaf0d4e069230393c821a3f" },
  { words: 8, sha256: "d691aa6d222ad49b6a334e80f00f4052dbc69721145f70f22e918cae87caba3c" },
];

/** Minúsculas, apóstrofo tipográfico → reto, pontuação → espaço, espaços colapsados. */
export function normalizeForMatch(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^\p{L}\p{N}_'-]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}

/** Quantas amostras aparecem no texto (janelas de N palavras comparadas por SHA-256). */
export function verbatimMatches(text: string, samples: readonly VerbatimSample[]): number {
  const words = normalizeForMatch(text).split(" ");
  const wanted = new Set(samples.map((s) => s.sha256));
  const found = new Set<string>();
  for (const size of new Set(samples.map((s) => s.words))) {
    for (let i = 0; i + size <= words.length; i++) {
      const digest = createHash("sha256")
        .update(words.slice(i, i + size).join(" "))
        .digest("hex");
      if (wanted.has(digest)) found.add(digest);
    }
  }
  return found.size;
}

export const CECR_NOTICE = "© Conseil de l'Europe, 2021";
export const CECR_MAX_WORDS = 500;

/** Problemas de direitos num texto redistribuível (metodologia, Skill). */
export function rightsIssues(text: string, label = "arquivo"): string[] {
  const issues: string[] = [];
  if (/\]\([^)]*\.pdf\)/i.test(text) || /(?:^|[\s(`])official\//m.test(text)) {
    issues.push(`${label}: link para PDF ou pasta de documentos oficiais`);
  }
  const verbatim = verbatimMatches(text, FEI_VERBATIM_SAMPLES);
  if (verbatim > 0) issues.push(`${label}: ${verbatim} trecho(s) literal(is) conhecido(s) da FEI`);
  const quoted = text
    .split("\n")
    .filter((line) => line.startsWith(">"))
    .map((line) => line.replace(/^>\s?/, ""))
    .join(" ");
  if (quoted.trim()) {
    const words = quoted.split(/\s+/).filter(Boolean).length;
    if (!text.includes(CECR_NOTICE)) issues.push(`${label}: citação em bloco sem ${CECR_NOTICE}`);
    if (words > CECR_MAX_WORDS) {
      issues.push(`${label}: citações em bloco com ${words} palavras (máximo ${CECR_MAX_WORDS})`);
    }
  }
  const sources = new Map<string, string>();
  for (const row of text.matchAll(/^\|\s*([A-Z]{2,5}-\d)\s*\|(.*)$/gm)) {
    sources.set(row[1] ?? "", row[2] ?? "");
  }
  for (const cite of new Set(
    [...text.matchAll(/\[([A-Z]{2,5}-\d)[,\]\s]/g)].map((m) => m[1] ?? ""),
  )) {
    const row = sources.get(cite);
    if (!row) issues.push(`${label}: fonte ${cite} citada sem linha na tabela de fontes`);
    else if (!/https:\/\/\S+/.test(row)) issues.push(`${label}: fonte ${cite} sem endereço https`);
  }
  return issues;
}

export type ServerTool = { readOnly: boolean };

/** Ferramentas registradas no servidor MCP (supabase/functions/mcp/server.ts) e se são só leitura. */
export function serverTools(serverSource: string): Map<string, ServerTool> {
  const tools = new Map<string, ServerTool>();
  // server.registerTool("nome", …) e registerAppTool(server, "nome", …) (ferramenta com UI).
  for (const block of serverSource
    .split(/server\.registerTool\(|registerAppTool\(\s*server,/)
    .slice(1)) {
    const name = block.match(/^\s*"([a-z_]+)"/)?.[1];
    const readOnly = block.match(/readOnlyHint:\s*(true|false)/)?.[1];
    if (name && readOnly) tools.set(name, { readOnly: readOnly === "true" });
  }
  return tools;
}

/**
 * Tabela "| `ferramenta` | leitura/mutação | …" de uma Skill: cada ferramenta precisa existir no
 * servidor e o tipo declarado precisa bater com `readOnlyHint` (leitura separada de mutação, TRK-01).
 */
export function toolTableIssues(
  skillMd: string,
  tools: Map<string, ServerTool>,
  label = "SKILL.md",
): string[] {
  const issues: string[] = [];
  const rows = [...skillMd.matchAll(/^\|\s*`([a-z_]+)`\s*\|\s*(leitura|mutação)\s*\|/gm)];
  if (rows.length === 0) issues.push(`${label}: sem tabela de ferramentas`);
  for (const [, name = "", kind] of rows) {
    const tool = tools.get(name);
    if (!tool) issues.push(`${label}: ferramenta ${name} não existe no servidor MCP`);
    else if (tool.readOnly !== (kind === "leitura")) {
      issues.push(`${label}: ${name} declarada como ${kind}, mas readOnlyHint é ${tool.readOnly}`);
    }
  }
  return issues;
}
