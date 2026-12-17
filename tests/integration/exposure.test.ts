/**
 * BE-04 — o que a Data API expõe (ADR-19): só o schema api; app e public fora; GraphQL fora; token
 * forjado recusado. Roda contra o stack local.
 */
import { createHmac, randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createUser, deleteUser, rest, type TestUser } from "./lib/stack.ts";

let a: TestUser;

beforeAll(async () => {
  a = await createUser("exp-a");
});
afterAll(async () => {
  await deleteUser(a);
});

function forgedToken(sub: string, role: string, alg: "HS256" | "none"): string {
  const enc = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = enc({ alg, typ: "JWT" });
  const payload = enc({
    sub,
    role,
    aud: "authenticated",
    exp: Math.floor(Date.now() / 1000) + 600,
  });
  if (alg === "none") return `${header}.${payload}.`;
  const signature = createHmac("sha256", randomBytes(32))
    .update(`${header}.${payload}`)
    .digest("base64url");
  return `${header}.${payload}.${signature}`;
}

describe("schemas expostos", () => {
  it.each(["app", "public", "auth", "graphql_public"])(
    "schema %s não é alcançável pela Data API",
    async (schema) => {
      const response = await rest("/rest/v1/productions", a.accessToken, {
        headers: { "accept-profile": schema },
      });
      expect(response.status).toBe(406);
    },
  );

  it("tabela do app não existe no schema exposto", async () => {
    const response = await rest("/rest/v1/productions", a.accessToken);
    expect(response.status).toBe(404);
  });

  it("GraphQL não responde", async () => {
    const response = await rest("/graphql/v1", a.accessToken, {
      body: { query: "{ __typename }" },
    });
    expect(response.status).toBeGreaterThanOrEqual(400);
  });

  it("a descrição OpenAPI do schema api não lista tabelas", async () => {
    const response = await rest("/rest/v1/", a.accessToken, {
      headers: { accept: "application/openapi+json" },
    });
    const paths = Object.keys((response.body as { paths?: object }).paths ?? {});
    expect(paths.filter((p) => p !== "/" && !p.startsWith("/rpc/"))).toEqual([]);
  });
});

describe("tokens", () => {
  it("token assinado com outra chave é recusado", async () => {
    const response = await rest("/rest/v1/", forgedToken(a.id, "authenticated", "HS256"));
    expect(response.status).toBe(401);
  });

  it("token sem assinatura (alg none) pedindo service_role é recusado", async () => {
    const response = await rest("/rest/v1/", forgedToken(a.id, "service_role", "none"));
    expect(response.status).toBe(401);
  });
});
