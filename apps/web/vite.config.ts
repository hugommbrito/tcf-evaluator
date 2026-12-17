import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// Variáveis VITE_* vêm dos arquivos .env da raiz (ignorados pelo Git). Só valores públicos chegam ao
// bundle (URL do projeto, chave publicável, lista de destinos); o build confere com check-secrets.
// Para desenvolver contra o stack local, use `.env.development.local` com os valores de `supabase status`.
export default defineConfig({
  envDir: fileURLToPath(new URL("../..", import.meta.url)),
  server: { host: "127.0.0.1", port: 5173, strictPort: true },
  build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 1200 },
  resolve: { dedupe: ["react", "react-dom"] },
});
