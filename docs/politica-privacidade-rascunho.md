# Política de privacidade — RASCUNHO 0.1.0 (proposta para aprovação do proprietário)

> **Rascunho do BE-11, não vigente.** Nenhum dado real é coletado antes da aprovação do proprietário (BACKLOG §15) e, recomendado, de uma revisão jurídica. Não afirma conformidade com nenhuma lei específica. Pendências: canal de contato, nome do produto (marca TCF®, REL-01) e revisão jurídica.
> A tela de consentimento e a página da conta citam esta versão (`PRIVACY_POLICY_VERSION = 0.1.0`). Uma versão nova pode pedir consentimento de novo.

## 1. O serviço

O TCF Canada Writing Coach é um serviço gratuito, sem anúncios nem venda de dados, mantido por uma pessoa física, que guarda correções de Expression écrite feitas no ChatGPT para você acompanhar sua evolução. Não tem vínculo com a France Éducation international, o IRCC ou a OpenAI. As notas são estimativas pedagógicas de treino, nunca resultados oficiais.

## 2. O que guardamos

| Dado | Quando | Para quê |
|---|---|---|
| Conta: e-mail do login Google e um identificador interno | Ao entrar | Saber que os dados são seus |
| Consentimentos (histórico de cada decisão, com data, versão desta política e canal) | Ao decidir | Respeitar e comprovar suas escolhas |
| Perfil: meta NCLC, data da prova, idioma (todos opcionais) | Se você informar | Mostrar a distância até a meta |
| Produções: enunciado, documentos da Tâche 3, seus textos e versões revisadas | Só com o armazenamento autorizado | Histórico e comparação de versões |
| Avaliações: as sete seções, erros identificados, estimativas, referências, metodologia | Só com o armazenamento autorizado | Histórico e gráficos de evolução |
| Dados técnicos: datas, origem do registro (ChatGPT ou importação), versões, identificadores de operação | Em cada operação | Gravação confiável sem duplicar |
| Logs técnicos sem conteúdo (evento, código de erro, tempo de resposta, identificador da requisição) | Em cada requisição | Operação e segurança |

**Não guardamos** a conversa inteira do ChatGPT, localização, documentos de identidade, dados de saúde ou de imigração. **Use dados fictícios** nos textos: não escreva nomes reais, endereços ou outras informações pessoais suas ou de terceiros.

## 3. Consentimentos

- **Armazenamento:** permite guardar produções e avaliações. Sem ele, a correção no ChatGPT continua funcionando, mas nada é salvo.
- **Estatísticas anônimas:** independente do armazenamento; permite que seus registros entrem em contagens agregadas de grupos com pelo menos 10 pessoas, sem textos nem identificação.
- Você concede pela tela de conexão da conta ou pela página da conta. O ChatGPT não consegue conceder por você; pode apenas revogar, a seu pedido.
- Revogar o armazenamento bloqueia novas gravações na hora. Os dados já guardados ficam até você excluí-los.

## 4. Onde os dados ficam e quem processa

- Banco de dados e login: Supabase, região Canadá (`ca-central-1`).
- Site da conta: Vercel.
- Login: Google (só para autenticar).
- As conversas acontecem no ChatGPT, sob os termos e a política da OpenAI; este serviço recebe só o que o ChatGPT envia às ferramentas (enunciado, texto, avaliação).

## 5. Quem tem acesso

- Você, pela sua conta, pelo ChatGPT conectado e pela página da conta.
- O mantenedor tem acesso técnico ao banco (não há criptografia de ponta a ponta). Ele se compromete a não ler conteúdo individual, exceto para atender um pedido seu de suporte ou um incidente de segurança. As ferramentas de operação mostram só números agregados.
- Ninguém mais. Não vendemos nem compartilhamos dados.

## 6. Retenção

| O quê | Por quanto tempo |
|---|---|
| Dados da conta e registros | Enquanto a conta existir, ou até você excluí-los |
| Exclusão a pedido | Imediata no banco em uso |
| Backups criptografados | 30 dias; exclusões feitas depois de um backup são reaplicadas se ele for restaurado |
| Registro de exclusões (sem conteúdo) | 30 dias |
| Logs técnicos da plataforma | Cerca de 1 dia |

## 7. Seus controles

Na página da conta: exportar todos os seus dados (JSON), mudar ou revogar consentimentos, desconectar o ChatGPT, excluir a conta. No ChatGPT: excluir uma avaliação ou produção (com confirmação). Excluir a conta aqui não apaga o histórico das suas conversas no ChatGPT, e apagar conversas no ChatGPT não apaga os dados daqui.

## 8. Segurança

Isolamento por conta verificado por testes, acesso só com login, conexão criptografada, backups criptografados, registros técnicos sem conteúdo. Nenhum sistema é livre de risco; em caso de incidente que afete seus dados, você será avisado.

## 9. Contato

Canal privado a definir pelo proprietário antes do beta.
