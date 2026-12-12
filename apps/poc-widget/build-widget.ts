/**
 * Depois do `vite build`: embute o JS no HTML (um único documento, como o host carrega o recurso
 * `ui://`), confere que não há segredo nem URL de rede no resultado e gera o módulo
 * supabase/functions/mcp/widget.generated.ts usado pela Edge Function.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const dist = join(here, "dist");
const out = join(here, "../../supabase/functions/mcp/widget.generated.ts");

let html = readFileSync(join(dist, "index.html"), "utf8");
const scripts = [...html.matchAll(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g)];
if (scripts.length !== 1)
  throw new Error(`esperado 1 script de módulo, encontrado ${scripts.length}`);
const [tag, src] = scripts[0] as unknown as [string, string];
const code = readFileSync(join(dist, src.replace(/^\//, "")), "utf8").replaceAll(
  "</script",
  "<\\/script",
);
html = html.replace(tag, () => `<script type="module">${code}</script>`);

const leftovers = readdirSync(join(dist, "assets")).filter((f) => !src.endsWith(f));
if (leftovers.length) throw new Error(`assets não embutidos: ${leftovers.join(", ")}`);
if (/<link[^>]+rel="stylesheet"/.test(html)) throw new Error("CSS externo não embutido");

// O widget não pode carregar nada de fora nem carregar credenciais.
for (const pattern of [/sb_(secret|publishable)_[A-Za-z0-9]/, /eyJhbGciOi/, /\.supabase\.co/]) {
  if (pattern.test(html)) throw new Error(`conteúdo proibido no widget: ${pattern}`);
}

writeFileSync(
  out,
  `// GERADO por apps/poc-widget/build-widget.ts — não editar à mão.\n` +
    `// Widget MCP Apps da PoC (POC-08): ${html.length} caracteres.\n` +
    `export const WIDGET_HTML: string = ${JSON.stringify(html)};\n`,
);
console.log(
  `widget gerado: ${(html.length / 1024).toFixed(1)} KiB → ${out.replace(join(here, "../.."), "")}`,
);
