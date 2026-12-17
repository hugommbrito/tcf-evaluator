/**
 * Medição de latência pelo MCP no stack LOCAL (NFR-08: medir, não prometer). Usuário sintético
 * criado e apagado. Não representa o projeto hospedado; serve de linha de base do código.
 * Uso: node scripts/ops/latency.ts [repetições=30]
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { call, connect } from "../../tests/integration/lib/mcp.ts";
import { oauthTokens } from "../../tests/integration/lib/oauth.ts";
import { createUser, deleteUser, rpc } from "../../tests/integration/lib/stack.ts";

const runs = Number(process.argv[2] ?? "30");
const payload = (
  JSON.parse(
    readFileSync(
      fileURLToPath(
        new URL(
          "../../packages/schemas/fixtures/valid/save-assessment-t2-complete.json",
          import.meta.url,
        ),
      ),
      "utf8",
    ),
  ) as { data: Record<string, unknown> }
).data;

const user = await createUser("lat");
await rpc("set_consent", user.accessToken, {
  p_purpose: "storage",
  p_granted: true,
  p_policy_version: "0.1.0",
});
const mcp = await connect((await oauthTokens(user)).accessToken);

async function measure(label: string, fn: () => Promise<unknown>) {
  const times: number[] = [];
  for (let i = 0; i < runs; i++) {
    const t = performance.now();
    await fn();
    times.push(performance.now() - t);
  }
  times.sort((x, y) => x - y);
  const pct = (p: number) =>
    times[Math.min(times.length - 1, Math.ceil((p / 100) * times.length) - 1)] ?? 0;
  console.log(
    `${label}: p50 ${pct(50).toFixed(0)} ms · p95 ${pct(95).toFixed(0)} ms (${runs} chamadas)`,
  );
}

await measure("get_profile", () => call(mcp, "get_profile"));
await measure("save_assessment (Tâche 2 completa)", () =>
  call(mcp, "save_assessment", { ...payload, request_id: randomUUID() }),
);
await measure("list_assessments", () => call(mcp, "list_assessments", { limit: 20 }));
await mcp.close();
await deleteUser(user);
