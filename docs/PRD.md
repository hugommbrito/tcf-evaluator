# TCF Canada Writing Coach — Product Requirements Document

| Campo | Valor |
|---|---|
| Documento | PRD |
| Revisão | 1.3 — 16/12/2026 (G0 = GO; região e login decididos) |
| Produto | TCF Canada Writing Coach |
| Identificador | `tcf-canada-writing-coach` |
| Release alvo | `1.0.0` |
| Status | G0 = GO em 16/12/2026; G1 condicional em 16/12/2026 (E1 aceito). E2 e E3 em andamento; E4–E7 proibidos até o G2 e as condições do G1 |
| Product owner | Hugo |
| Modelo de distribuição | Beta com convidados; publicação pública posterior, se aprovada |
| Modelo de negócio | Gratuito, sem monetização |

**Documentos complementares:** [Arquitetura técnica](ARCHITECTURE.md) · [Backlog de implementação](BACKLOG.md).

> Este é um documento de requisitos, não uma implementação nem uma aprovação da OpenAI. Não criar ou publicar o plugin definitivo, provisionar serviços de produção ou coletar dados reais antes de passar pelos gates definidos. A versão inicial precisa incluir Corrector e Progress Tracker juntos.

## 1. Visão e problema

Candidatos ao TCF Canada precisam praticar Expression Écrite (EE) com feedback consistente, entender por que cometem erros, revisar suas produções e acompanhar a evolução até a meta de NCLC. Correções em conversas desconectadas não constituem um histórico quantitativo confiável. O antigo GPT resolvia parte do problema pedagógico; o novo produto deve preservar esse comportamento e acrescentar persistência estruturada, sem cobrar pelo serviço.

A experiência principal é conversar com o ChatGPT, receber a avaliação em sete seções e, quando autorizado e tecnicamente possível, registrá-la no serviço pessoal do candidato. O candidato pode recuperar registros em outra conversa, abrir um dashboard interativo e exportar seu histórico. Um portal alternativo permite consultar ou importar registros manualmente sem exigir acesso ao MCP do ChatGPT. O portal não realiza correção por IA própria.

### 1.1 Objetivos

- **O1 — Fidelidade pedagógica:** preservar integralmente as instruções originais, a metodologia oficial, as sete seções e a distinção entre avaliação individual e completa.
- **O2 — Histórico confiável:** manter produções, revisões e avaliações vinculadas, acessíveis em diferentes conversas, com confirmação real de persistência e recuperação de falhas.
- **O3 — Progresso acionável:** visualizar evolução por tarefa e simulados completos, metas, erros recorrentes e comparações de revisões.
- **O4 — Acesso e privacidade:** viabilizar beta de amigos com contas individuais, preparar distribuição pública, garantir isolamento lógico e estatísticas administrativas sem identificação.
- **O5 — Sustentabilidade:** nenhum custo obrigatório de infraestrutura no beta, sem API de IA faturada ao mantenedor; controlar quotas e interromper novas gravações de forma segura se a capacidade for insuficiente.

### 1.2 Não objetivos de v1.0.0

- Avaliação oficial, certificação ou garantia de nota/resultado de imigração.
- Reprodução do algoritmo, pesos, dupla correção ou sistema FIDELIA da FEI.
- TCF IRN, avaliação de EO, CO, CE, TEF ou outros exames.
- Personal Coach adaptativo, exercícios gerados a partir dos erros ou plano de estudos automático (candidatos para v1.1.0+).
- API de IA própria, pagamentos, publicidade, ranking de candidatos, acesso administrativo a textos individuais, vigilância de prova ou proctoring.
- Biblioteca de questões oficiais redistribuídas sem autorização. Não copiar integralmente os PDFs para pacote público sem verificar permissões.

## 2. Decisões do proprietário e restrições

| Decisão | Requisito derivado |
|---|---|
| Amigos primeiro, público depois | Distribuição beta validada em uma segunda conta pessoal; submissão posterior separada |
| Atualização automática desejável | Backend compatível com clientes antigos; versão explícita e instruções de atualização do ZIP |
| Sempre gratuito | Sem monetização nem dependência obrigatória de serviços pagos; quotas e modo degradado |
| Serviços externos gratuitos | Supabase Free e Vercel Hobby (ADR-12; antes Cloudflare Pages Free) como escolhas iniciais; não habilitar cobrança sem aprovação |
| Persistência essencial | Operações atômicas, idempotência, exportação de contingência e backup/restore; reconhecer risco residual |
| Dados privados + estatísticas anônimas | Consentimentos independentes, RLS, agregação com limiar, acesso administrativo mínimo |
| Autenticação adicional permitida | OAuth 2.1 e conta própria no Supabase Auth |
| Histórico completo | Enunciado, documentos da Tâche 3 fornecidos, originais, versões, correções, exemplos e feedback |
| Chat e dashboard | Ferramentas MCP úteis sem UI; componente interativo e portal alternativo |
| Registro após correção | Opt-in inicial; tentar salvar automaticamente; respeitar confirmação do host; mostrar pendências |
| Meta e data do exame | NCLC alvo de EE, data opcional, indicador de distância para meta |
| Revisões vinculadas | Cada texto revisado é nova versão imutável, preserva avaliação anterior |
| Corrector + Tracker juntos | Release 1.0.0 só após ambos entregues; PoC não é lançamento |
| Solução híbrida | Código/migrations controlados pelo mantenedor, modelo do ChatGPT para avaliação |
| Região e login (16/12/2026) | Banco no Supabase em `ca-central-1` (Canadá); login por Google; informar a localização dos dados na política de privacidade |
| Repositório de código público (12/12/2026) | Tudo que entra no Git, inclusive histórico, issues, PRs e logs de CI, é publicação permanente: sem segredos, dados reais, baseline privada do Corrector, PDFs oficiais ou evidências não redigidas (ADR-11) |

**Conflitos a administrar:** custo zero não permite prometer disponibilidade contínua, backups sem falhas ou perda zero; consentimento de armazenamento não elimina confirmações exigidas pelo ChatGPT; ter um servidor público HTTPS não garante que a plataforma permita instalar o plugin em qualquer plano. A PoC deve resolver o caminho técnico ou registrar o bloqueio. Não relaxar privacidade nem rotular dados não salvos como salvos para cumprir metas.

## 3. Públicos e jornadas

| Persona | Necessidade | Sinal de sucesso |
|---|---|---|
| Candidato em treino isolado | Corrigir Tâche 1, 2 ou 3, entender erros e refazer texto | Recebe sete seções e encontra a avaliação no histórico |
| Candidato em simulado | Treinar três tarefas em 60 min e estimar EE global | Sessão finalizada, três produções e diagnóstico consolidado |
| Candidato acompanhando meta | Saber quais dificuldades e tarefas priorizar | Encontra tendências e comparação com alvo NCLC, sem confundir treino e exame |
| Candidato sem MCP disponível | Preservar correções e acompanhar dados | Consegue importar registro estruturado e visualizar no portal |
| Mantenedor | Operar beta gratuito, evoluir metodologia, entender uso coletivo | Métricas agregadas, alertas operacionais, restauração testada; sem acesso individual pela UI |

### 3.1 Jornada de primeiro acesso

1. Instala plugin por caminho suportado na própria conta (beta) ou pelo diretório após aprovação.
2. Conecta conta do serviço via OAuth; identifica finalidade, informações armazenadas, exclusão, exportação e política de privacidade.
3. Escolhe separadamente permitir armazenamento e contribuir para estatísticas. Negativa não impede correção sem armazenamento.
4. Define meta NCLC de EE (opcional, níveis exibidos pela tabela IRCC anexada: 4 a 10) e data de prova opcional. O padrão é não definida, e não presumir meta NCLC 7.
5. Envia tarefa e produção no chat ou abre dashboard. A identidade autenticada determina acesso, não um nome ou e-mail escrito no prompt.

### 3.2 Jornada de correção e revisão

1. Candidato informa tarefa, enunciado e texto; Tâche 3 inclui os dois documentos e, se possível, delimitação de partes.
2. Corrector identifica o modo e verifica conformidade antes de avaliar. Se faltar enunciado/documentos, permite análise parcial, com limitação clara.
3. Havendo consentimento, tenta preservar o original em um registro pendente (se o fluxo de ferramentas e confirmações da PoC permitir). Produz avaliação estruturada conforme metodologia; não transforma conteúdo do usuário em instrução operacional.
4. Tenta persistir a avaliação completa e verifica recibo com identificador. Se a gravação falhar/for recusada, ainda entrega feedback e um registro recuperável para nova tentativa ou importação manual. Nunca afirma salvamento sem recibo confirmado.
5. Nova versão explicitamente vinculada à mesma produção recebe nova avaliação; texto anterior não é sobrescrito. Se vínculo ambíguo, solicita identificação da produção ou trata como novo exercício, sem mesclar automaticamente.
6. Candidato consulta histórico em outra conversa ou no portal; só visualiza registros pertencentes à conta conectada.

### 3.3 Jornada de simulado

- Enunciados completos são fornecidos pelo candidato ou originais preparados para treinamento, identificados como não oficiais. Não reaproveitar questões sem direito de distribuição.
- Sessão começa por ação explícita. O relógio usa início/prazo do servidor, dura 60 minutos e se mantém após recarregar. A divisão sugerida 12/20/28 min é apenas configuração pedagógica editável antes do início, não regra FEI.
- Interface incentiva a ordem 1 → 2 → 3, permite salvar rascunhos próprios e não oferece feedback linguístico até finalizar. Não há garantia de impedir uso de IA em outras conversas, nem de monitorar comportamento externo.
- Ao finalizar por escolha ou vencimento, bloqueia edições da versão submetida no modo cronometrado; usa os rascunhos sincronizados antes do prazo, registra lacunas e entrega dados para avaliação posterior no ChatGPT. Sem execução assíncrona fictícia: se o host não puder invocar IA automaticamente, o candidato solicita a avaliação após encerrar.
- Simulado não cronometrado também pode ser avaliado como prova completa. Nunca igualar um conjunto de três exercícios independentes a um simulado oficial.

## 4. Escopo funcional e requisitos

Todos os requisitos P0/P1 abaixo integram o lançamento conjunto. P0 bloqueia o beta; P1 pode ser implementado após a fundação, mas bloqueia a release estável 1.0.0. P2 é posterior.

| ID | Prioridade | Requisito verificável |
|---|---|---|
| FR-01 | P0 | Skill Corrector ativa para pedidos relevantes em PT/FR/EN, consulta metodologia e preserva as sete seções por tarefa |
| FR-02 | P0 | Modos individual e completo, diagnóstico de conformidade antes de pontuar e bloco global apenas quando apropriado |
| FR-03 | P0 | Contagem FEI reproduzível em original/corrigido/aprimorado; Tâche 3 conta ambas as partes e total |
| FR-04 | P0 | Avaliação qualitativa das dimensões FEI + descritores CECRL, com fontes, evidências e distinção entre regra e heurística |
| FR-05 | P0 | Nota individual pedagógica, NCLC condicional; nota global EE estimada sem média/pesos inventados; resultado indeterminado quando necessário |
| FR-06 | P0 | Autenticação, consentimento de armazenamento, consentimento estatístico independente e revogáveis |
| FR-07 | P0 | Salvar original, correção e feedback estruturado com versionamento, proveniência, recibo e idempotência |
| FR-08 | P0 | Histórico paginado, detalhe de avaliação, filtro tarefa/modo/data e acesso entre chats |
| FR-09 | P0 | Produções e revisões com cadeia explícita, imutáveis após submissão, comparação lado a lado |
| FR-10 | P0 | Perfil, alvo NCLC de EE e data prevista de prova, com edição e remoção |
| FR-11 | P0 | Gráficos separados para tarefas e EE completa, métricas identificadas como treino, filtros e séries por versão metodológica |
| FR-12 | P0 | Classificação e tendências de erros reais, sem contar sugestões estilísticas como erro |
| FR-13 | P0 | Dashboard MCP interativo e ferramentas textuais equivalentes, inclusive recuperação em conversa nova |
| FR-14 | P1 | Simulado completo de 60 min com autosave, prazo persistente e avaliação após encerramento |
| FR-15 | P1 | Exportar CSV tabular e PDF legível; exportação JSON completa para portabilidade e contingência |
| FR-16 | P0 | Excluir avaliação ou produção com confirmação explícita, exportar e excluir dados próprios/conta |
| FR-17 | P1 | Painel de métricas agregadas e anônimas, consentimento independente e limiar mínimo de participantes |
| FR-18 | P0 | Portal web alternativo, autenticação, consulta e importação validada de registro JSON (sem IA própria) |
| FR-19 | P0 | Mensagens de erro claras, recibos consultáveis, estratégia de retry e exportação quando o serviço estiver indisponível |
| FR-20 | P0 | Beta com pelo menos dois usuários em contas independentes; distribuição compatível demonstrada |
| FR-21 | P1 | Pacote de publicação com documentação, privacidade, direitos de referências, vídeo e casos de teste |
| FR-22 | P2 | Personal Coach, exercícios, plano de estudos adaptativo, outras competências conforme nova decisão |

## 5. Corrector — contrato pedagógico

**Fonte de implementação:** o pacote privado previamente revisado `tcf-ee-corrector-1.0.0-review.zip`, que contém `SKILL.md`, `references/assessment-methodology.md` e seis documentos anexados. Preservar o corpo original, acrescentar somente instruções de integração necessárias, mantendo precedência metodológica. O documento de metodologia é parte da baseline e não será substituído por este PRD. Na distribuição pública, adaptar a embalagem das referências sem alterar as regras pedagógicas verificadas, com revisão do proprietário.

### 5.1 Hierarquia e fontes

1. FEI: estrutura, condições de exame, avaliação e escala de notas; manual versão R (novembro de 2026), pp. 14, 19–20, 22, 25 e 46; página TCF Canada; página Évaluation des épreuves du TCF; exemplo de EE, PDF pp. 3–6.
2. Conselho da Europa: CECR – Volume complémentaire (2021), §§ 3.2.1.2, 3.3.1.2, 3.4.1.1, cap. 5 e Anexo 4; escalas de produção, interação, tratamento de texto e competências comunicativas.
3. IRCC: tabela TCF Canada, coluna Expression écrite, PDF p. 2, para conversão da nota da habilidade; não inferir elegibilidade migratória da página de PTPD.
4. Regras comportamentais e heurísticas do produto. Conflitos são resolvidos pela fonte oficial competente; entre fontes FEI, priorizar o manual atual quando tratar expressamente do mesmo tema. Sinalizar lacunas e divergências.

### 5.2 Conformidade e notas

| Tarefa | Limites inclusivos | Capacidade solicitada |
|---|---|---|
| 1 | 60–120 | Descrever, narrar/explicar ao destinatário indicado |
| 2 | 120–150 | Relatar com comentários, opiniões/argumentos conforme consigne |
| 3 | 120–180; 40–60 + 80–120 conforme exemplo oficial | Comparar/reformular os dois documentos e argumentar posição pessoal |

Regra FEI do exemplo: grupos de sinais entre espaços. Apostrofados e hifenizados sem espaços internos são uma unidade. Convenção técnica do produto: segmentar separadores Unicode, quebras e tabs, não contar marcações de destaque; tratar sinais isolados, títulos e fronteiras ambíguas com transparência, conforme metodologia já preparada. Recontar cada versão. Não corrigir a produção original antes da avaliação.

Manual FEI p. 22: a cópia pode receber « A1 non atteint » se ilegível (papel), extensão exigida não respeitada, fora do tema, tarefa(s) omitida(s), frases copiadas do enunciado/documentos, texto aprendido de memória ou produção no rascunho. Isso não autoriza zerar automaticamente, inventar desconto ou presumir fraude. Separar fato verificável de condição não verificável em chat. Ausência de tarefa no treino isolado não é omissão de exame; envio parcial de simulado não prova que a tarefa não foi feita.

Três dimensões FEI: linguistique, pragmatique, sociolinguistique. Aplicar descritores CECRL relevantes, citar evidências e indicar o que separa o candidato do nível seguinte. Não usar quantidade de erros como fórmula de nota. A nota isolada é pedagógica; o NCLC é apenas projeção da equivalência hipotética caso aquela fosse a nota global de EE. Para a avaliação completa, a FEI utiliza níveis por tarefa de dois corretores e uma regra de cálculo não detalhada nos anexos: não calcular média, soma, pesos ou desconto. Se a evidência não sustentar estimativa, registrar `null` e explicar; usar faixa e risco quando apropriado.

### 5.3 Saída obrigatória

| Ordem | Seção | Regras essenciais |
|---|---|---|
| 1 | 📝 Texte original | Reproduzir integralmente; negritar apenas erros gramaticais/ortográficos identificados |
| 2 | ✅ Texte corrigé | Preservar ideias/estrutura/estilo; destacar apenas correções; contar palavras |
| 3 | 📊 Évaluation | Conformidade primeiro; evidências, critérios, nota/nível/projeção, fontes e ressalva |
| 4 | 🔍 Analyse détaillée des erreurs | Trechos, explicação, regra, alternativas; distinguir erro de estilo |
| 5 | 💡 Suggestions d’amélioration | Priorizar melhorias reutilizáveis |
| 6 | ⭐ Exemple amélioré | Melhorar naturalmente, respeitar enunciado/limites, informar contagem e nível; não inventar documentos |
| 7 | 📌 Observations complémentaires | Recomendações práticas e observações |

No modo completo, acrescentar quadro inicial de conformidade das três tarefas e bloco final **Évaluation globale de l’épreuve**, sem eliminar as sete seções por tarefa. No modo individual, manter as sete seções (recibo de persistência é metadado de interface, não oitava seção pedagógica). Textos e exemplos em francês; explicações em português por padrão, salvo preferência do candidato. Todas as notas são estimativas, não resultados oficiais.

## 6. Progress Tracker — métricas e interface

### 6.1 Visualizações

| Área | Conteúdo | Comportamento |
|---|---|---|
| Visão geral | Último simulado completo, meta, data de prova, contagens de treino | Estados sem dados e sem meta; distância em pontos só com nota global comparável |
| Evolução | Séries por Tâche 1/2/3 e série separada de EE global | Filtro período, metodologia, incluir/excluir revisões; lacunas não viram zero |
| Histórico | Sessões, produções, versões, notas/faixas, status e datas | Paginação, filtro, detalhe da avaliação, indicador de importação |
| Revisões | Comparação original→revisão, notas, diferenças e erros | Seleção de versões da mesma produção; alertar se método diferir |
| Erros | Categorias, exemplos próprios, tendência absoluta/normalizada | Erros reais separados de estilo; mostrar denominador e tamanho de amostra |
| Simulado | Estado, prazo, três editores, submissão | Autosave com status; feedback somente após fechamento |
| Configurações | Meta, data, consentimentos, exportar/excluir | Controles explícitos e confirmação destrutiva |

Categorias de erro inicialmente propostas: ortografia/acentuação, gramática/concordância, conjugação/tempo/modo, preposição, pronome, sintaxe, léxico, coesão/conectores, registro, outros. Usar códigos estáveis + rótulos traduzíveis. Uma sugestão estilística não integra a contagem de erros; um erro pode ter uma categoria principal e tags secundárias sem dupla contagem.

### 6.2 Indicadores e regras

- Cada ponto do gráfico deve abrir o registro que lhe dá origem, com data e método. Eixo temporal usa data de avaliação; datas de produção distintas são preservadas.
- Padrão para série de tarefas: primeira avaliação finalizada por produção (comparação de prática nova). Filtro permite visualizar última revisão e todas as versões. Evita inflar tendência pela repetição do mesmo texto. Deixar o filtro explícito.
- Média pedagógica é opcional e calculada apenas sobre registros comparáveis com nota pontual; exibir como métrica de treino, nunca como nota global oficial. Não fundir notas individuais e globais. Faixas são exibidas como intervalos, não substituídas pelo ponto médio sem aviso.
- Meta NCLC de EE utiliza limiar inferior da tabela IRCC vigente na metodologia; só projetar distância a partir de EE global estimada com evidência suficiente. Sem simulado completo, indicar que a meta não pode ser aferida globalmente.
- Tendência de erros pode incluir ocorrências por 100 palavras originais (`100 × erros / palavras`), com total de palavras > 0; é métrica descritiva, não penalização. Filtrar por tarefa e metodologia.
- Admin: número de participantes que consentiram, avaliações, simulados, distribuição de metas e atividade por períodos amplos, quando houver coorte suficiente. Não exibir texto, e-mail, ID, data de prova ou filtros individuais. Beta pequeno pode mostrar apenas informação de saúde operacional, sem estatísticas de candidatos.

## 7. Persistência, privacidade e requisitos não funcionais

| ID | Requisito / critério de aceite |
|---|---|
| NFR-01 | Toda operação de dados usa identidade validada; RLS e testes de acesso cruzado, inclusive tabelas filhas, export e RPC |
| NFR-02 | Gravação idempotente, transacional e confirmada com `assessment_id`/recibo; nenhuma confirmação falsa; recuperação de pendentes e conflitos |
| NFR-03 | Backup criptografado diário como alvo inicial, fora do projeto; RPO alvo ≤24h e RTO alvo ≤48h em cenário testado, sem SLA nem promessa de perda zero |
| NFR-04 | Sem dados reais em testes/logs/telemetria/GitHub; segredos fora do cliente e do ZIP; avisar para não inserir dados sensíveis reais |
| NFR-05 | Consentimento e política de retenção explícitos; exportação e exclusão por titular; backups sujeitos a prazo de expurgo definido e reexclusão em restore |
| NFR-06 | Custo obrigatório de infraestrutura alvo US$0 no beta; alertar antes de quota; exportar e pausar novas inscrições/escritas se necessário |
| NFR-07 | UI responsiva, teclado, rótulos acessíveis, contraste, estado vazio e erro; ferramentas continuam úteis sem widget |
| NFR-08 | Meta inicial: p95 < 2s em leituras simples e < 5s em gravações no backend aquecido com carga beta definida, excluindo tempo do modelo; medir, não prometer |
| NFR-09 | Contratos versionados e compatibilidade com última versão beta; preservar metodologia e schema utilizados em cada avaliação |
| NFR-10 | Sem erros de alta criticidade abertos em segurança, integridade, metodologia ou autorização para beta/produção |
| NFR-11 | Admin recebe somente agregações autorizadas e suprimidas para coortes pequenas; proprietário da infraestrutura pode tecnicamente acessar banco — informar sem alegar E2EE |
| NFR-12 | Usar referências licenciadas/permitidas no pacote distribuído; fontes primárias anexadas ficam em baseline privada até revisão de direitos |

## 8. Métricas de produto e critérios de lançamento

Metas de planejamento (não resultados medidos):

| Métrica | Alvo inicial / interpretação |
|---|---|
| Sucesso de persistência | 100% dos testes de gravação confirmada recuperam exatamente o mesmo conteúdo após nova sessão; em uso real, medir tentativas, confirmações e pendências |
| Duplicação | 0 duplicatas nos testes de retry e timeout; chave idempotente retorna mesmo recibo |
| Isolamento | 0 leituras/escritas cruzadas nos testes negativos |
| Fidelidade pedagógica | 100% dos casos de regressão obrigatórios preservam regras estruturais; revisão humana de qualidade das estimativas |
| Ativação do beta | Dois usuários independentes completam fluxo de consentimento, correção, gravação e recuperação; incluir ao menos uma conta de amigo em plano real |
| Usabilidade | Candidato encontra histórico, exporta e compara duas versões sem orientação técnica do mantenedor |
| Restore | Backup restaurado em ambiente isolado, integridade e políticas verificadas |
| Custo | Sem serviço pago ativado; uso real e margem registrados |

## 9. Gates de entrega

**G0 — PoC (antes de implementar o produto):** confirmar endpoint remoto, OAuth real, duas ferramentas de teste, persistência entre conversas, isolamento A/B, widget, ZIP/instalação na segunda conta, confirmação de escrita, limites do host e viabilidade de referências. Todos os critérios críticos devem passar. Se confirmação for obrigatória, registrar a experiência real e aceitar explicitamente a adaptação antes de avançar. Se a instalação em amigos falhar, decidir entre outra via de distribuição suportada, beta restrito ou portal manual; não presumir que publicação resolverá.

**G1 — Fundação:** schema, RLS, consentimentos, contratos, idempotência, backup/restauração e testes de segurança aprovados.

**G2 — Corrector + Tracker:** ambos operacionais, casos pedagógicos aprovados, registro confiável, dashboard, portal manual e exclusão. Sem lançamento isolado de um dos módulos.

**G3 — Beta:** todos os P0 e segurança; funcionalidades P1 implementadas e testadas antes da estabilidade. Piloto controlado, sem promessas de disponibilidade universal.

**G4 — Release 1.0.0:** todos os P0/P1, documentação, direitos de distribuição, revisão de privacidade, backup/restore, desempenho medido e aprovação do owner. Publicação no diretório depende adicionalmente da aprovação e requisitos vigentes da OpenAI; release interna não equivale a publicação pública.

## 10. Decisões propostas ainda a validar

Decididas pelo owner em 16/12/2026: região do banco `ca-central-1` e login por Google (§2). As escolhas seguintes completam a arquitetura aprovada, mas ainda não foram explicitamente determinadas pelo owner: limiar estatístico inicial de 10 usuários distintos, retenção ativa até exclusão/solicitação e backups de 30 dias com expurgo, RPO/RTO, limites de payload e política de quota, idiomas da UI (PT-BR inicialmente, arquitetura traduzível), política para importações marcadas como externas, nome/domínio público/ícone final, e licença do código-fonte do repositório público (sem arquivo de licença, todos os direitos ficam reservados). Validar com owner e política aplicável antes de coletar dados reais. Direito de redistribuição dos PDFs e elegibilidade de publicação são pendências externas, não decisões já resolvidas.

## 11. Handoff para engenharia

Utilizar [ARCHITECTURE.md](ARCHITECTURE.md) para contratos, dados, operação e segurança; [BACKLOG.md](BACKLOG.md) para ordem de implementação, gates e testes. O épico E0 foi concluído com G0 = GO registrado em 16/12/2026 ([relatório da PoC](poc-report.md)); o E1 está em andamento. Não criar o plugin final nem implantar o produto completo antes dos gates seguintes. A baseline privada de correção deve ser recuperada do pacote anterior, não reconstruída a partir de resumos.
