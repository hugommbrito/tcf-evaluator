import { defineConfig } from "vite";

// O widget vira um único HTML (JS e CSS embutidos pelo build-widget.ts): o host carrega o recurso
// `ui://` como texto, sem servir arquivos separados. Nada de rede nem de credenciais no bundle.
export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: true,
    modulePreload: false,
    target: "es2022",
    cssCodeSplit: false,
    // Um só arquivo por desenho (o host carrega o recurso inteiro): sem divisão de chunks.
    chunkSizeWarningLimit: 1200,
  },
  resolve: { dedupe: ["react", "react-dom"] },
});
