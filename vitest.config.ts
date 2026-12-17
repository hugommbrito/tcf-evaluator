import { defineConfig } from "vitest/config";

// Testes Node/Vitest de packages/, apps/ e scripts/.
// Código de supabase/functions roda em Deno e é conferido com `deno check` (e `deno test` quando houver).
export default defineConfig({
  test: {
    include: ["packages/*/src/**/*.test.ts", "apps/*/src/**/*.test.ts", "scripts/**/*.test.ts"],
    environment: "node",
    passWithNoTests: false,
  },
});
