# Matriz de referências e direitos (POC-13 / T0-11)

> Levantamento de 12/12/2026. Relata o que os termos de cada editor dizem; **não é parecer jurídico**. Decisões finais de distribuição pública passam por revisão antes da submissão (REL-01, REL-03).
> Documento público (ADR-11): só citações curtas, URLs oficiais e decisões. Nenhum documento é redistribuído aqui.

## Onde ficam as cópias

- Base privada em `private/references/` (ignorada pelo Git), com `SHA256SUMS`: manual da FEI, CECR volume complementar, as duas páginas da FEI salvas em PDF, a página do IRCC e o prompt original do GPT.
- **Exceção:** o exemplo de prova de EE da FEI **não é mantido**. A capa diz « Interdiction formelle de photocopier ou de conserver ce document sous peine de poursuites ». Só o link oficial.
- O pacote revisado `tcf-ee-corrector-1.0.0-review.zip` não existe mais. **Decisão do proprietário (16/12/2026):** `private/corrector-package` (`SKILL.md`, `assessment-methodology.md`, `plugin.json`, `openai.yaml`) é o conteúdo dele; o `SHA256SUMS` dessa pasta é a referência da baseline (COR-01). Ele não traz PDFs nem o exemplo de prova.

## Matriz

| # | Fonte | Edição / data | Páginas | Condição de uso (resumo e trecho) | Repo público | Pacote do plugin | Metodologia derivada |
|---|---|---|---|---|---|---|---|
| 1 | FEI — *Manuel du candidat au TCF* ([download](https://www.france-education-international.fr/document/manuelcandidattoutes20dc3a9clinaisonsi); página de referência [TCF Canada](https://www.france-education-international.fr/test/tcf-canada)) | Version R, novembre 2026 | 68 | Sem licença própria. As [mentions légales](https://www.france-education-international.fr/mentions-legales) liberam só « documents publics ou officiels »; o resto exige « l'accord de l'auteur ». Traz grades © Conseil de l'Europe/Didier e a marca TCF® registrada no INPI | Não | Não | Link + paráfrase dos fatos (limites de palavras, estrutura das provas, critérios), citando seção e página |
| 2 | Conselho da Europa — *CECR, Volume complémentaire* ([versões](https://www.coe.int/fr/web/common-european-framework-reference-languages/cefr-companion-volume-and-its-language-versions)) | Décembre 2021, ISBN 978-92-871-8646-1 | 292 | « La reproduction d'extraits (jusqu'à 500 mots) est autorisée, sauf à des fins commerciales », com integridade e contexto, citando « © Conseil de l'Europe, 2021 » | Não (documento inteiro) | Não (documento inteiro) | Paráfrase + link; extratos curtos de descritores permitidos (≤ 500 palavras, não comercial, com ©) |
| 3 | FEI — página [Évaluation des épreuves du TCF](https://www.france-education-international.fr/article/evaluation-epreuves-tcf) | salva em 2026 | 1 | Sem aviso próprio; vale a cláusula geral da FEI (« toute reprise… conditionnée à l'accord de l'auteur ») | Não | Não | Link + paráfrase |
| 4 | FEI — página [TCF Canada](https://www.france-education-international.fr/test/tcf-canada) | salva em 2026 | 4 | Idem 3 | Não | Não | Link + paráfrase |
| 5 | FEI — exemplo de prova de Expression écrite ([exemplos](https://www.france-education-international.fr/test/exemples-epreuves-tcf)) | EE00demo2022 | 8 | « © France Éducation international » em todas as páginas; proibição expressa de fotocopiar **ou conservar** | Não | Não | **Só link.** Nenhum enunciado reproduzido; exemplos e fixtures do produto são originais |
| 6 | IRCC / Canada.ca — [Comment trouver votre niveau de compétence linguistique…](https://www.canada.ca/fr/immigration-refugies-citoyennete/services/etudier-canada/travail/apres-obtention-diplome/admissibilite/resultats-linguistique.html) | modificada em 2026-05-27 | 3 | [Avis Canada.ca](https://www.canada.ca/fr/transparence/avis.html): reprodução total ou parcial **não comercial** permitida, com exatidão, título, autor e menção de que é reprodução da versão disponível na URL | Tabela factual com fonte, sim | Idem | Tabela TCF Canada → NCLC (Expression écrite) com fonte, URL e data; conferir a vigência a cada versão da metodologia |
| 7 | Prompt original do GPT (`docs/tcf-ee-corrector-instructions.md`) | — | — | Texto do proprietário; publicação autorizada por ele em 12/12/2026 | Sim (já publicado) | Sim | Base do corpo da Skill |

**Tabela IRCC conferida (TCF Canada, Expression écrite → NCLC):** 4–5 → 4, 6 → 5, 7–9 → 6, 10–11 → 7, 12–13 → 8, 14–15 → 9, 16–20 → 10. Igual ao mapeamento da ARCHITECTURE §6.2.

## Política proposta (candidata a ADR — aceite do proprietário)

1. Nenhum PDF ou página oficial entra no repositório público nem no pacote do plugin.
2. A metodologia distribuída é **texto próprio**: fatos (limites de palavras, estrutura das provas, escala de notas, tabela NCLC) parafraseados com fonte, seção/página, URL oficial e data de consulta.
3. Do CECR, só extratos curtos de descritores quando forem necessários, dentro do limite de 500 palavras, sem fim comercial e com « © Conseil de l'Europe, 2021 ». Produto gratuito, sem monetização (PRD §2); se isso mudar, rever.
4. Da FEI, nada copiado: só links e paráfrase. Exemplos de prova e fixtures de teste do produto são originais.
5. A base privada (PDFs, pacote revisado) fica em `private/` e serve só como fonte de conferência e para o digest da metodologia (ARCHITECTURE §6.2).

## Riscos e pendências

- **Marca TCF®.** O manual informa que a marca e o logo TCF são registrados no INPI. O nome "TCF Canada Writing Coach" e qualquer identidade visual precisam de revisão antes da publicação (PRD §10, REL-01): evitar o logo, deixar claro que não há vínculo com a FEI e avaliar outro nome.
- **Manual da FEI como "documento oficial".** As mentions légales liberam documentos públicos ou oficiais, mas o manual mistura material de terceiros (© CoE/Didier). Tratado aqui como não redistribuível; se a redistribuição for desejada, pedir autorização à FEI.
- **Pacote revisado.** Resolvido em 16/12/2026 (`private/corrector-package`, sem o exemplo de EE). As regras que dependiam do exemplo de prova ficam como paráfrase com página e link oficial (decisão 2 do proprietário).
- **Leitura de referência após instalação.** Ainda depende do teste do pacote `tcf-poc-test` no ChatGPT (código `REF-TCF-7Q4X`, POC-09).
