import { defineConfig } from "vitest/config";

// Testes Node/Vitest de packages/, apps/ e scripts/.
// Código de supabase/functions roda em Deno e é conferido com `deno check` (e `deno test` quando houver).
export default defineConfig({
  test: {
    include: [
      "packages/*/src/**/*.test.{ts,tsx}",
      "apps/*/src/**/*.test.{ts,tsx}",
      "scripts/**/*.test.ts",
    ],
    environment: "node",
    passWithNoTests: false,
  },
});
