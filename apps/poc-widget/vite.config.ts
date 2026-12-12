import { defineConfig } from "vite";

// O widget vira um único HTML (JS embutido pelo build-widget.ts): o host carrega o recurso
// `ui://` como texto, sem servir arquivos separados.
export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: true,
    modulePreload: false,
    target: "es2022",
  },
});
