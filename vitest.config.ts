import { defineConfig } from "vitest/config";

// Testes Node/Vitest de packages/ e apps/.
// Código de supabase/functions roda em Deno e é testado com `deno test` (a partir do POC-05).
export default defineConfig({
  test: {
    include: ["packages/*/src/**/*.test.ts", "apps/*/src/**/*.test.ts"],
    environment: "node",
    passWithNoTests: false,
  },
});
