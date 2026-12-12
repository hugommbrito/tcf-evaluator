import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// Variáveis VITE_* vêm do .env.local da raiz do repositório (ignorado pelo Git).
// Só valores públicos: URL do projeto e chave publicável.
export default defineConfig({
  envDir: fileURLToPath(new URL("../..", import.meta.url)),
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
