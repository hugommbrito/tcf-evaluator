# Revisão de ameaças — fundação (BE-11, 16/12/2026)

> Documento público (ADR-11). Cobre o que o E1 construiu: banco (`app`/`api`), servidor MCP, tela de consentimento e conta (`apps/web`), backups, CI e repositório. O Corrector e o portal do histórico (E2/E3) terão revisão própria antes do G2.

## Ativos

| Ativo | Por que importa |
|---|---|
| Textos e avaliações dos candidatos (`app.*`) | Conteúdo pessoal voluntário; isolamento entre titulares é requisito crítico |
| Consentimentos e log de exclusões | Prova do que o titular autorizou e do que pediu para apagar |
| Tokens OAuth e sessões (Auth) | Dão acesso aos dados do titular |
| Backups criptografados | Contêm tudo acima, inclusive hashes de senha e tokens |
| Chaves e senhas (`.env.local`, gerenciador de senhas) | Controle total do projeto |
| Repositório público e CI | Tudo o que entra é publicação permanente |

## Atores

Titular autenticado; outro titular (B); cliente OAuth legítimo (ChatGPT); cliente OAuth registrado por terceiro (registro dinâmico aberto); visitante anônimo; texto do usuário com instruções embutidas (injeção no modelo); mantenedor com acesso ao banco; contribuidor externo no GitHub.

## Ameaças, mitigações e evidência

| # | Ameaça (STRIDE) | Mitigação | Evidência automatizada | Risco residual |
|---|---|---|---|---|
| T-01 | B lê ou altera dados de A (I/T) | RLS por `auth.uid()` em todas as tabelas; FKs compostas por titular; funções `api` invoker com filtro explícito; `NOT_FOUND` sem revelar existência | `rls.test.sql`, `domain_schema.test.sql`, isolamento A/B em todos os testes de integração | Baixo |
| T-02 | Token do ChatGPT usado fora do MCP com mais poder que o necessário (E) | Tabelas fora da Data API (só funções em `api`); conceder consentimento e excluir conta só por sessão própria (ADR-19) | `exposure.test.ts`; `identity`/`deletion` (403 para o token OAuth) | Baixo: o token lê e grava o que o próprio titular pode, pelas mesmas funções |
| T-03 | Cliente OAuth de terceiro obtém consentimento (S) | Tela recusa destino fora da lista (`chatgpt.com`); mostra destino e aviso; limpeza de clientes sem uso | `policy.test.ts` (destinos); `operations.test.sql` (limpeza) | **Médio:** um terceiro pode criar um conector próprio no ChatGPT (destino `chatgpt.com`) e induzir a vítima a aprovar; depende de o ChatGPT amarrar o `state` à sessão de quem iniciou. Reavaliar CIMD ou cliente fixo (C-2) antes do beta |
| T-04 | Conteúdo do usuário induz o modelo a gravar, conceder consentimento ou excluir (T/E) | Consentimento checado na transação; concessão impossível pelo token OAuth; exclusão exige `confirm: true` e descrição pede confirmação explícita; descrições dizem que texto do usuário é dado | `save.test.sql`, `identity.test.sql`, `deletion.test.ts` | Médio: o modelo ainda pode excluir uma avaliação se for convencido; mitigado pela confirmação e por ser o próprio dado do titular. Testar no COR-08 (PED-15) |
| T-05 | Falso "salvo" ou duplicação (T) | Transação única, recibo como última inserção, hash canônico, `already_saved`/conflito, recibo removido na exclusão; respostas "NÃO confirmado" com registro recuperável | `save.test.ts` (corridas, resposta perdida), `deletion.test.ts` | Baixo |
| T-06 | Escalada de papel (E) | `anon` sem nada; `authenticated` sem herança administrativa; só duas funções `SECURITY DEFINER`, com checagem do principal; nenhuma função troca de papel; privilégios padrão revogados | `security_guards.test.sql` (lista fechada de definer, sem `SET ROLE`, objetos de prova), `rls.test.sql` | Baixo. `SET ROLE` é checado contra o usuário da sessão (`authenticator`): a proteção é o cliente não executar SQL livre |
| T-07 | Token forjado, expirado ou de outra audiência (S) | JWKS ES256, emissor e audiência do MCP exigidos; sessão do portal recusada pelo MCP | `exposure.test.ts`, `identity.test.ts` | Baixo |
| T-08 | Vazamento por logs (I) | Logs só com campos técnicos e `correlation_id`; erros genéricos para falhas internas | Auditoria de logs no BE-10; `errors.test.ts` | Baixo. Logs do Supabase retidos 1 dia |
| T-09 | Vazamento pelo repositório público ou CI (I) | `check:secrets` (diff, arquivos, bundle), `.gitignore` com `*.zip`/`*.pdf`/`private/`, CI sem segredos e sem artefatos, actions por SHA, push protection | `scan.test.ts`; varredura em todo CI | Baixo |
| T-10 | Vazamento por backup (I) | AES-256-GCM, senha separada do destino (proposta), destino privado, dumps em claro apagados mesmo em falha | Ciclo de backup no CI | Médio até o destino e a senha estarem definidos (BE-09) |
| T-11 | Negação de serviço ou estouro da cota Free (D) | Corpo ≤ 256 KiB, página ≤ 50, 120 gravações/hora por titular, pausa por cota, retrato de saúde | `operations.test.sql`, `identity.test.ts` (413) | Médio: leituras não têm limite de taxa próprio; dependem dos limites do Supabase |
| T-12 | XSS na tela de consentimento ou na conta (T/I) | Conteúdo externo só como texto (nunca `innerHTML`); CSP estrita com o endereço exato do projeto; `frame-ancestors 'none'` | Revisão de código; CSP gerada no build | Baixo |
| T-13 | Dados excluídos voltam num restore (R/I) | Log de exclusões e `app.reapply_deletions` antes de reabrir | `deletion.test.sql` (restore simulado) | Baixo, se o log posterior ao snapshot estiver disponível |
| T-14 | Mantenedor acessa conteúdo individual (I) | Só agregados nas funções de operação; política informa que o dono da infraestrutura tem acesso técnico (NFR-11), sem alegar E2EE | `operations.test.sql` (retrato sem conteúdo) | Aceito e informado |
| T-15 | Hook de audiência falha e derruba o login (D) | Função simples, testada; troca de hook só depois da migration (runbook de transição) | `identity.test.sql` | Baixo |
| T-16 | Dependência comprometida (supply chain) | Versões exatas, idade mínima de publicação do pnpm, scripts de instalação bloqueados, `deno.lock` congelado | `check:deno --frozen`, `install --frozen-lockfile` | Baixo |

## Itens para antes do beta (não bloqueiam o G1 técnico)

1. T-03: decidir entre manter DCR com a lista de destinos ou migrar para cliente fixo/CIMD, conforme o que o ChatGPT aceitar.
2. T-10: destino externo e guarda da senha do backup.
3. T-11: limite de leitura por titular, se o uso medido no beta pedir.
4. T-04: casos de injeção do PED-15 no COR-08, já com a Skill do Corrector.
