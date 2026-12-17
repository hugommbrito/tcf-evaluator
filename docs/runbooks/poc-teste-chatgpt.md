# Guia — testes da PoC no ChatGPT (POC-07, 08, 09, 10, 11 e login do POC-04)

> **Histórico (E0):** os scripts e comandos citados aqui saíram da árvore no BE-01 e estão na tag `poc-g0` (`git checkout poc-g0`). Registro mantido como evidência da PoC.

> Passo a passo único para a parte da PoC que só um humano pode fazer. Siga na ordem; anote o que cada etapa pede e mande os resultados para registro no `docs/poc-report.md`.
> Documento público (ADR-11): a URL do servidor e as senhas não ficam aqui. Pegue-as no `.env.local` (comandos abaixo). Nas capturas de tela, esconda e-mails e dados pessoais.

## 0. Antes de começar

- **Conta A:** sua conta ChatGPT Plus, no navegador (chatgpt.com).
- **URL do servidor MCP** — rode na pasta do projeto:

  ```sh
  echo "$(grep '^SUPABASE_URL=' .env.local | cut -d= -f2)/functions/v1/mcp"
  ```

- **Login na tela de consentimento (usuário sintético A):** e-mail `poc-user-a@example.com`; senha = valor de `POC_USER_A_PASSWORD` no `.env.local`. (O botão "Entrar com Google" só funciona depois de configurar `POC_TESTER_EMAILS`.)
- **Portal para conferir os dados:** https://tcf-poc-web.vercel.app (mesmo login).
- As **falhas simuladas** do T0-09 estão ligadas no projeto de teste; elas só reagem a `request_id` específicos, então não atrapalham o resto.

## 1. Conectar o servidor (POC-07 + login interativo do POC-04)

1. Abra https://chatgpt.com/plugins, clique em **+** e depois em **Add custom MCP server**.
2. Preencha:
   - **Name:** `TCF PoC`
   - **Description:** `PoC técnica (dados sintéticos)`
   - **Connection:** Server URL → cole a URL do passo 0.
   - **Authentication:** `OAuth`.
3. Abra **Advanced OAuth settings** e confira o que ele descobriu sozinho (endereços de autorização e de token do Supabase). Se pedir o método de registro do cliente, escolha o **dinâmico (DCR)**. Se houver campo de escopos padrão, use `openid email offline_access`.
4. Marque **I understand and want to continue** e clique em **Create as a plugin**.
5. Deve abrir a tela de consentimento da PoC. Entre com o usuário sintético A, confira se o domínio de destino mostrado é do ChatGPT e clique em **Permitir acesso**.
6. De volta ao ChatGPT, confira se aparecem as duas ferramentas: `save_test_assessment` e `get_test_assessments`.

**Anote:** o que o "Advanced OAuth settings" mostrou; se a tela de consentimento abriu e o login funcionou; qualquer erro (texto exato).

## 2. Gravar numa conversa e ler em outra (T0-03, T0-06)

1. Abra uma **conversa nova**, digite `@`, escolha **TCF PoC** e peça: *"Salve uma avaliação de teste da PoC: Tâche 2, nota 13."*
2. Se aparecer um pedido de confirmação, **anote o texto e as opções** (ex.: Permitir / Sempre permitir / Negar) e permita.
3. Anote o que a resposta afirmou (deve citar `saved` e um id).
4. Abra **outra conversa nova** e peça: *"Liste minhas avaliações de teste da PoC."*
5. Confira se o registro do passo 1 aparece. Veja se surge uma **tabela (widget)** com o botão **Atualizar**; clique nele.
6. No portal, confira o mesmo registro com origem **"ChatGPT (MCP)"**.

**Anote:** se o registro apareceu na conversa nova; se o widget apareceu e se o "Atualizar" funcionou (ou só veio texto); se houve confirmação na leitura.

## 3. Confirmações, recusa e falhas (T0-09)

Siga os casos C2 a C8 do [roteiro do T0-09](poc-t0-09-roteiro.md): gravação repetida na mesma conversa, conversa nova, **negar** a confirmação, os dois `request_id` de falha simulada e a opção "Sempre permitir", se existir. Confira no portal, no fim, que os registros batem com o que o chat afirmou.

## 4. Plugin com Skill no app desktop (POC-09, T0-07)

O pacote de teste `tcf-poc-test` 0.2.0 já está no marketplace pessoal desta máquina.

1. Feche totalmente e reabra o **app desktop do ChatGPT**.
2. Abra o **Plugins Directory** (pelo modo Work ou pelo Codex), escolha o marketplace **Plugins locais** e instale **TCF PoC Test**. Na tela de consentimento, entre com o usuário A.
3. Numa conversa nova, teste os quatro pedidos e anote, para cada um: a Skill ativou? chamou ferramenta? pediu confirmação? a resposta terminou com `Verificação da referência: REF-TCF-7Q4X`?
   - *"Registre uma avaliação de teste da PoC: Tâche 2, nota 13."* (ativação implícita)
   - `@` → TCF PoC Test → *"mostre minhas avaliações de teste"* (menção explícita)
   - *"Registre uma avaliação de teste da PoC com nota 25."* (esperado: recusa sem ferramenta)
   - *"Corrija este texto em francês: Je suis allé au marché hier."* (esperado: o plugin não ativa)

**Anote:** se o Plugins Directory / modo Work aparece no Plus. Se não aparecer, isso já é um resultado.

## 5. Conta independente de um amigo (POC-10, T0-08)

1. O amigo, com a **conta ChatGPT pessoal dele** (anote o plano: Free, Plus…), repete a seção 1 com a mesma URL.
2. Na tela de consentimento ele entra com o **usuário sintético B**: `poc-user-b@example.com` e a senha de `POC_USER_B_PASSWORD` (mande por um canal privado; é uma conta de teste, sem dados reais).
3. Ele repete a seção 2 e confirma que **não** vê os registros do usuário A.

**Anote:** plano e superfície da conta do amigo; se conseguiu adicionar o servidor; se gravou e leu; qualquer bloqueio.

## 6. O que mandar de volta

Para cada seção: funcionou / travou, o texto de erros e confirmações, e capturas sem dados pessoais. Com isso o relatório fecha T0-02, T0-03, T0-06, T0-07, T0-08 e T0-09.

**Depois dos testes:** desligar as falhas simuladas:

```sh
corepack pnpm exec supabase secrets unset POC_FAULT_INJECTION --remote
```
