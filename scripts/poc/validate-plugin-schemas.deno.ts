/**
 * POC-09 — valida plugin.json e mcp.json do pacote de teste contra os JSON Schemas oficiais do
 * Agent Plugins 1.0.0 (draft 2020-12). Roda no Deno para não acrescentar dependência ao projeto:
 *   corepack pnpm exec deno run --no-lock --allow-read=private --allow-net=agent-plugins.org,registry.npmjs.org \
 *     scripts/poc/validate-plugin-schemas.deno.ts
 * Resultado esperado documentado: o mcp.json no formato da OpenAI (auth em extensions dentro do
 * servidor) NÃO passa no schema portátil, que fecha o objeto do servidor (N-22).
 */
import Ajv2020 from "npm:ajv@8.20.0/dist/2020.js";

const PKG = "private/plugins/tcf-poc-test";
const BASE = "https://agent-plugins.org/schemas/1.0.0";
type Validator = ((doc: unknown) => boolean) & {
  errors?:
    | { instancePath: string; message?: string; params?: { additionalProperty?: string } }[]
    | null;
};
const ajv = new (
  Ajv2020 as unknown as new (
    opts: object,
  ) => { compile(schema: unknown): Validator }
)({
  allErrors: true,
  strict: false,
});

let failures = 0;
for (const name of ["plugin", "mcp"]) {
  const schema = await (await fetch(`${BASE}/${name}.schema.json`)).json();
  const doc = JSON.parse(await Deno.readTextFile(`${PKG}/${name}.json`));
  const validate = ajv.compile(schema);
  const ok = validate(doc);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}.json contra ${name}.schema.json`);
  if (!ok) {
    failures++;
    for (const e of validate.errors ?? []) {
      console.log(
        `      ${e.instancePath || "/"} ${e.message}${e.params?.additionalProperty ? ` (${e.params.additionalProperty})` : ""}`,
      );
    }
  }
}
Deno.exit(failures ? 1 : 0);
