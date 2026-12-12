/**
 * POC-08 — widget MCP Apps de teste, renderizado pelo host (ChatGPT, Inspector) para o resultado de
 * `get_test_assessments`. Não tem credenciais nem acesso à rede: recebe dados do host e, no botão
 * "Atualizar", pede ao host que chame a ferramenta no servidor (app.callServerTool).
 * Dados do servidor são validados pelo mesmo contrato do servidor e exibidos como texto.
 */
import { App } from "@modelcontextprotocol/ext-apps";
import { GetTestAssessmentsOutput, TOOL_NAMES } from "@tcf/poc-contracts";

function required<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`estrutura do widget incompleta: ${selector}`);
  return element;
}

const content = required<HTMLElement>("#content");
const status = required<HTMLElement>("#status");
const refresh = required<HTMLButtonElement>("#refresh");

function setStatus(text: string, isError = false): void {
  status.textContent = text;
  status.className = isError ? "error" : "";
}

function cell(text: string, numeric = false): HTMLTableCellElement {
  const td = document.createElement("td");
  td.textContent = text;
  if (numeric) td.className = "num";
  return td;
}

function render(structured: unknown): void {
  const parsed = GetTestAssessmentsOutput.safeParse(structured);
  if (!parsed.success) {
    setStatus("Resposta do servidor em formato inesperado.", true);
    return;
  }
  const { items } = parsed.data;
  if (items.length === 0) {
    content.replaceChildren();
    setStatus("Nenhuma avaliação de teste ainda.");
    return;
  }
  const table = document.createElement("table");
  const head = document.createElement("tr");
  for (const label of ["Data", "Tarefa", "Nota"]) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = label;
    head.append(th);
  }
  table.append(head);
  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "short", timeStyle: "short" });
  for (const item of items) {
    const row = document.createElement("tr");
    row.append(
      cell(dateFormat.format(new Date(item.created_at))),
      cell(`Tâche ${item.task}`),
      cell(`${item.score}/20`, true),
    );
    table.append(row);
  }
  content.replaceChildren(table);
  setStatus(`${items.length} registro(s). Atualizado agora.`);
}

const app = new App({ name: "tcf-poc-widget", version: "0.1.0" });

app.ontoolresult = (result) => {
  if (result.isError) {
    setStatus("A consulta falhou no servidor.", true);
    return;
  }
  render(result.structuredContent);
};

refresh.addEventListener("click", async () => {
  refresh.disabled = true;
  setStatus("Atualizando…");
  try {
    const result = await app.callServerTool({
      name: TOOL_NAMES.getTestAssessments,
      arguments: { limit: 20 },
    });
    if (result.isError) setStatus("A consulta falhou no servidor.", true);
    else render(result.structuredContent);
  } catch {
    setStatus("Não foi possível atualizar agora.", true);
  } finally {
    refresh.disabled = false;
  }
});

app.connect().catch(() => setStatus("Não foi possível conectar ao host.", true));
