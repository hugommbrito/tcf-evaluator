/**
 * Depois do `vite build`: gera dist/vercel.json com os cabeçalhos de segurança e a CSP fixada no
 * endereço do projeto Supabase do build (S-09: nada de `*.supabase.co`). A hospedagem do portal do
 * produto é decidida no TRK-08; o formato serve à Vercel (ADR-12) e é só texto de cabeçalho.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";

const root = fileURLToPath(new URL("../..", import.meta.url));
const mode = process.env["MODE"] ?? "production";
const env = loadEnv(mode, root, "VITE_");
const supabaseUrl = env["VITE_SUPABASE_URL"];
if (!supabaseUrl) throw new Error("VITE_SUPABASE_URL ausente no build");
const origin = new URL(supabaseUrl).origin;

const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  `connect-src 'self' ${origin}`,
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const config = {
  $schema: "https://openapi.vercel.sh/vercel.json",
  rewrites: [{ source: "/((?!assets/).*)", destination: "/index.html" }],
  headers: [
    {
      source: "/(.*)",
      headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
      ],
    },
  ],
};
writeFileSync(
  fileURLToPath(new URL("dist/vercel.json", import.meta.url)),
  `${JSON.stringify(config, null, 2)}\n`,
);
console.log("dist/vercel.json gerado (CSP com o endereço do projeto do build)");
