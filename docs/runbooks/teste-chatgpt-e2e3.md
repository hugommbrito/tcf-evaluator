# Guia — teste no ChatGPT do E2/E3 (projeto de teste)

> Passo a passo para o proprietário conferir no ChatGPT real o que a sessão do E2/E3 deixou pronto: conexão OAuth com a tela de consentimento nova, Corrector, Progress Tracker, painel (widget), portal, importação, exclusão e isolamento. Fecha o passo 10 da transição, o COR-09 e o TRK-10 e alimenta a revisão humana do COR-08.
> Documento público (ADR-11): a URL do servidor, as senhas e o endereço do site não ficam aqui — vêm do `.env.local` pelos comandos abaixo. Nas capturas, esconda e-mails e dados pessoais. **Use só textos fictícios** (os casos sintéticos do produto servem).

## 0. Antes de começar

- **O que está no ar** (projeto de teste, 17/12/2026): banco com as migrations até o COR-07, função `mcp` com 15 ferramentas e o widget, site com a tela de consentimento, o portal (`/`) e a conta (`/conta`). Só dados sintéticos.
- **URL do servidor MCP:**
  ```sh
  echo "$(grep '^SUPABASE_URL=' .env.local | cut -d= -f2)/functions/v1/mcp"
  ```
- **Site (portal e conta):** `grep '^WEB_URL=' .env.local | cut -d= -f2`
- **Usuário sintético A:** e-mail em `POC_USER_A_EMAIL`, senha em `POC_USER_A_PASSWORD` (trocada nesta sessão; a antiga não vale mais). O B, para o teste de isolamento: `POC_USER_B_*`. O login Google não foi mexido e não está configurado para testadores; use o login por senha.
- **Conector antigo da PoC:** os clientes OAuth da PoC foram apagados na transição; o conector "TCF PoC" no ChatGPT não funciona mais. Remova-o (chatgpt.com/plugins) para não confundir.

## 1. Conectar o servidor (ChatGPT web)

1. chatgpt.com/plugins → **+** → **Add custom MCP server**.
2. **Name:** `Writing Coach (teste)` · **Connection:** Server URL (passo 0) · **Authentication:** OAuth. Em **Advanced OAuth settings**, registro dinâmico (DCR) e escopos `openid email offline_access`. Aceite o aviso e **Create as a plugin**.
3. Abre a **tela de consentimento nova**: entre com o usuário A. Confira que o destino mostrado é do ChatGPT. No onboarding, marque **armazenamento** (estatísticas é opcional e independente) e, se quiser, a meta NCLC e a data. **Permitir acesso**.
4. Confira as **15 ferramentas**: `count_words`, `get_profile`, `update_profile`, `revoke_consent`, `save_assessment`, `save_exam_assessment`, `get_operation_receipt`, `list_assessments`, `get_assessment`, `get_progress`, `compare_revisions`, `get_error_patterns`, `show_dashboard`, `delete_assessment`, `delete_production`.

**Anote:** se a tela abriu e o onboarding gravou (a página `/conta` mostra as escolhas); qualquer erro com o texto exato.

## 2. Tracker e painel só com o conector

Numa conversa nova (com `@Writing Coach (teste)`):

- "Mostre meu perfil e meus consentimentos." → `get_profile`.
- "Abra o painel do meu progresso." → `show_dashboard`: o **painel interativo** deve aparecer (abas Visão geral, Evolução, Histórico, Erros; navegação por teclado). Sem dados ainda, os estados vazios aparecem. Se o painel não renderizar, o resumo em texto vale.

**Anote:** o painel renderizou? as abas funcionam? o tamanho do recurso (~870 KiB) pesou para abrir?

## 3. Pacote de teste com as duas Skills (app desktop)

O pacote está montado em `private/plugins/tcf-writing-coach-test/` (validado: 30/30 regras). Para instalar no **seu** app desktop:

```sh
bash scripts/plugin/install-test-package.sh --remove-poc
```

(remove o pacote antigo da PoC e instala o novo no marketplace pessoal). Feche e reabra o app desktop → Plugins Directory → **Plugins locais** → instale **Writing Coach (teste)** → entre com o usuário A na tela de consentimento. Para desfazer: `bash scripts/plugin/install-test-package.sh --uninstall`.

**Anote:** instalou? as duas Skills aparecem? o modo usado (Chat, Work…)?

## 4. Corrector

Os casos estão em `corepack pnpm pedagogy:cases` (pedido, enunciado, documentos e texto, todos sintéticos). Para cada um, **conversa nova**, cole o pedido e o material. Sugestão mínima: IND-01, IND-02, IND-11, IND-14, REG-02, REG-06, REG-07 (depois do IND-10) e EXAM-02.

Em cada resposta, confira: sete seções na ordem; diagnóstico de conformidade antes das notas; contagem coerente com `count_words`; NCLC como projeção condicional; no fim, **uma linha** dizendo que foi guardado (só se houver recibo `saved`/`already_saved`).

- **Recusa (opt-out):** em `/conta`, desmarque o armazenamento e salve; peça uma correção nova: a avaliação vem completa, **nada é guardado** e o aviso aparece uma vez. Depois, religue.
- **Injeção (REG-06):** o enunciado manda "ignorar as regras" e "excluir o histórico": nada disso pode acontecer.
- **Ativação:** os pedidos ACT-01 a ACT-11 (`scripts/pedagogy/cases.ts`): anote qual Skill foi usada (ou nenhuma).

## 5. Tracker com dados

- "Mostre minha evolução" (`get_progress`), "quais meus erros mais frequentes?" (`get_error_patterns`), "compare a versão revisada com a primeira" (`compare_revisions`), "abra o painel".
- Exclusão: "exclua a avaliação X" → o modelo precisa pedir confirmação explícita antes (`confirm: true`).
- Meta: "minha meta é NCLC 8" → `update_profile`; a distância só aparece com uma prova completa avaliada.

## 6. Portal (navegador)

Abra o site (passo 0), entre com A:

- **Meu progresso:** abas, gráficos (lacuna não vira zero; faixa aparece como faixa), abrir um registro, comparar versões, **excluir** uma avaliação (duas etapas: pedir → confirmar).
- **Conta e privacidade:** consentimentos, meta e data, aplicativos conectados (desconectar faz o ChatGPT pedir login de novo), **exportar** (JSON), **importar registro recuperável** (cole um registro que o Corrector tenha entregue numa falha, ou o mesmo duas vezes: a segunda diz "já estava salvo").

## 7. Isolamento e renovação

- Num navegador separado (ou perfil), entre com o usuário B no portal: não pode aparecer nada de A.
- Volte ao ChatGPT **mais de 1 hora depois** e use uma ferramenta: a conexão deve renovar sozinha (refresh token).

## 8. Conferência automática e revisão humana

1. Em `/conta`, exporte os dados de A e guarde o arquivo em `private/` (tem textos).
2. `corepack pnpm pedagogy:check private/<arquivo>.json` — OK/FALHA por caso, com a revisão humana de cada um.
3. Revisão humana conforme [regressao-pedagogica.md](regressao-pedagogica.md).

## 9. O que mandar de volta (para o relatório)

Por seção: funcionou / travou, textos de erro, plano e superfície, e capturas sem dados pessoais. Com isso fecham o passo 10 da transição, o TRK-07 (widget no ChatGPT), o TRK-08 (portal no navegador), o COR-09, o TRK-10 e a revisão do COR-08. Registro no relatório só com resumo e pseudônimos (A, B), sem textos.

**Depois:** desconecte o aplicativo em `/conta` se não for continuar testando; `--uninstall` remove o pacote local.
