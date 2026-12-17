/**
 * Widget MCP Apps (TRK-07; aprendizado do POC-08): o host renderiza o recurso ui://tcf/dashboard-v1.html
 * ao chamar `show_dashboard`. O painel do packages/ui usa uma fonte de dados que pede ao host para
 * chamar as ferramentas de leitura (sem rede nem credenciais aqui). Sem host, mostra um aviso: o resumo
 * em texto da ferramenta continua sendo o caminho sem widget.
 */
import { App } from "@modelcontextprotocol/ext-apps";
import { Dashboard, TABS, type TabId } from "@tcf/ui";
import "@tcf/ui/styles.css";
import { createRoot } from "react-dom/client";
import { createToolSource } from "./tool-source.ts";

const container = document.getElementById("root");
if (!container) throw new Error("#root ausente");
const root = createRoot(container);

const app = new App({ name: "tcf-dashboard", version: "1.0.0" });
const source = createToolSource((name, args) => app.callServerTool({ name, arguments: args }));

function tabFrom(args: unknown): TabId {
  const tab = (args as { tab?: unknown } | undefined)?.tab;
  return TABS.some((t) => t.id === tab) ? (tab as TabId) : "overview";
}

let rendered = false;
function render(initialTab: TabId): void {
  rendered = true;
  root.render(
    <Dashboard
      source={source}
      initialTab={initialTab}
      chartWidth={Math.min(560, window.innerWidth - 32)}
    />,
  );
}

app.ontoolinput = (params) => render(tabFrom(params.arguments));
app.ontoolresult = () => {
  if (!rendered) render("overview");
};

app
  .connect()
  .then(() => {
    if (!rendered) render("overview");
  })
  .catch(() => {
    root.render(
      <p role="alert">
        Não foi possível conectar ao ChatGPT. O resumo em texto da conversa continua valendo; o
        histórico também está no portal.
      </p>,
    );
  });
