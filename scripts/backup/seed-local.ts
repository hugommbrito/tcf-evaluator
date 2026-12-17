/**
 * Popula SÓ o stack local com dados sintéticos pelo caminho real (Auth, OAuth com cliente registrado,
 * consentimento pela sessão própria, gravações pelo MCP), para testar backup e restauração (BE-09).
 * Recusa rodar contra endereço que não seja local (tests/integration/lib/stack.ts).
 * Uso: node scripts/backup/seed-local.ts
 */

import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { call, connect } from "../../tests/integration/lib/mcp.ts";
import { oauthTokens } from "../../tests/integration/lib/oauth.ts";
import { createUser, rpc } from "../../tests/integration/lib/stack.ts";

function fixture(name: string): Record<string, unknown> {
  const path = fileURLToPath(
    new URL(`../../packages/schemas/fixtures/valid/${name}.json`, import.meta.url),
  );
  return (JSON.parse(readFileSync(path, "utf8")) as { data: Record<string, unknown> }).data;
}

for (const label of ["bkp-a", "bkp-b"]) {
  const user = await createUser(label);
  await rpc("set_consent", user.accessToken, {
    p_purpose: "storage",
    p_granted: true,
    p_policy_version: "0.1.0",
  });
  await rpc("update_profile", user.accessToken, { p_patch: { target_nclc: 7 } });
  const mcp = await connect((await oauthTokens(user)).accessToken);
  let saved = 0;
  for (const name of ["save-assessment-t2-complete", "save-assessment-t3-partial"]) {
    const r = await call(mcp, "save_assessment", { ...fixture(name), request_id: randomUUID() });
    if (r.structured?.["status"] === "saved") saved++;
  }
  await mcp.close();
  console.log(`${label}: usuário sintético com ${saved} avaliação(ões) salva(s) pelo MCP`);
}
