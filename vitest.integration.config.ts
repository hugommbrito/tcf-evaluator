import { defineConfig } from "vitest/config";

// Testes de integração contra o stack LOCAL do Supabase (`supabase start`): Data API, Auth e, a partir
// do BE-05, a Edge Function MCP. Em série: compartilham o mesmo banco.
export default defineConfig({
  test: {
    include: ["tests/integration/**/*.test.ts"],
    environment: "node",
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
