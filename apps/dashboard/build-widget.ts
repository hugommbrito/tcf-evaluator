/**
 * Depois do `vite build`: embute o JS e o CSS no HTML (um único documento, como o host carrega o recurso
 * `ui://`), confere que não há segredo, URL de projeto nem asset externo e gera
 * supabase/functions/mcp/widget.generated.ts, usado pela função (o CI confere que está em dia).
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
const [scriptTag, scriptSrc] = scripts[0] as unknown as [string, string];
const code = readFileSync(join(dist, scriptSrc.replace(/^\//, "")), "utf8").replaceAll(
  "</script",
  "<\\/script",
);
html = html.replace(scriptTag, () => `<script type="module">${code}</script>`);

const styles = [...html.matchAll(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)];
const inlined = new Set([scriptSrc]);
for (const [tag, href] of styles as unknown as Array<[string, string]>) {
  const css = readFileSync(join(dist, href.replace(/^\//, "")), "utf8").replaceAll(
    "</style",
    "<\\/style",
  );
  html = html.replace(tag, () => `<style>${css}</style>`);
  inlined.add(href);
}

const leftovers = readdirSync(join(dist, "assets")).filter(
  (f) => ![...inlined].some((s) => s.endsWith(f)),
);
if (leftovers.length) throw new Error(`assets não embutidos: ${leftovers.join(", ")}`);
if (/<link[^>]+rel="stylesheet"/.test(html)) throw new Error("CSS externo não embutido");
if (/(?:src|href)="https?:/.test(html)) throw new Error("asset externo no widget");

// O widget não pode carregar nada de fora nem carregar credenciais.
for (const pattern of [
  /sb_(secret|publishable)_[A-Za-z0-9]/,
  /eyJhbGciOi/,
  /[a-z]{20}\.supabase\.co/,
]) {
  if (pattern.test(html)) throw new Error(`conteúdo proibido no widget: ${pattern}`);
}

writeFileSync(
  out,
  "// GERADO por apps/dashboard/build-widget.ts — não editar à mão.\n" +
    `// Widget MCP Apps do Tracker (TRK-07): ${html.length} caracteres.\n` +
    `export const WIDGET_HTML: string = ${JSON.stringify(html)};\n`,
);
console.log(
  `widget.generated.ts: ${html.length} caracteres (${(Buffer.byteLength(html) / 1024).toFixed(0)} KiB)`,
);
