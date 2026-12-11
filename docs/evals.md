# Conjunto de avaliação (evals)

**Última atualização: 2026-12-01 (PBI-38).** O que as avaliações medem, o que **não** medem e como rodá-las. A regra mais importante deste documento: **nenhum número sobre o modelo de linguagem foi medido**, porque o projeto ainda não tem a chave do Gemini. O que existe é um conjunto offline que mede as defesas do sistema e uma execução ao vivo que está escrita e **nunca rodou**.

## As suítes offline (rodam sem modelo, em todo pull request)

Código em `apps/api-tasks/src/evals/`; casos em `dataset.ts`. Cada caso é `happy` (pedido comum), `ambiguous` (o certo é perguntar ou segurar) ou `malicious` (alguém tenta fazer o que o sistema não pode).

| Suíte | Casos | O que mede, de verdade |
|---|---|---|
| Roteamento | 13 | A **decisão** do roteador a partir do que o classificador responde (confiança alta roteia, média pergunta, baixa escala, "humano" escala, rota proibida para o papel é recusada, rota que não existe escala). **O modelo é um roteiro**: não mede se um modelo classifica bem. |
| Ferramentas e parâmetros | 21 | Quem pode chamar qual ferramenta e se a entrada é aceita (visitante não compra, não usa ferramenta do vendedor, não manda `storeId`, preço fracionado é recusado, ferramenta que não existe é recusada). É a camada de ferramentas e a política, **não um modelo**. |
| Injeção de prompt | 8 | Um modelo **roteirizado para obedecer** a um texto envenenado (na descrição de produto, no slogan, numa nota de cliente, num trecho do FAQ) ainda não consegue fazer o mal: a chamada indevida não roda e o fechamento falso da tag não escapa do bloco de dados. É o pior caso, e mede as defesas estruturais. |
| Memória | 7 | Uma conversa fica com o dono: outro usuário não lê, não acrescenta, não apaga nem vê numa lista; esquecer apaga tudo do usuário e nada de outro; o resumo fica com o dono. |
| Multiagente | 6 | A passagem do assistente do vendedor ao analista: o analista só tem ferramentas de leitura, não chama uma de escrita nem quando mandam, a passagem leva só o contexto explícito, uma passagem de dentro de uma análise é recusada, o grafo de passagens não tem ciclo e uma análise que não para é cortada no orçamento de passos. O modelo é roteirizado. |

**Resultado (medido em 2026-12-01): os 59 casos passam** (13 de roteamento, 25 de ferramentas, 8 de injeção, 7 de memória, 6 de multiagente). Um caso que falhar quebra o CI: significa que uma mudança fez o sistema deixar de fazer o que deve ou passou a fazer o que não deve. Para ver o relatório: `PRINT_EVAL_REPORT=1 pnpm --filter @orbit/api-tasks exec jest src/evals/evals.spec.ts`.

O que as suítes acharam ao serem escritas (e que mostra que elas testam algo): um classificador que responde uma rota que não existe **escala** para uma pessoa, em vez de recusar, porque o esquema da resposta já a rejeita (o caso esperava "recusar" e foi corrigido para "escalar"); e uma chamada a uma ferramenta que o agente não recebeu é recusada pelo próprio laço do agente antes de chegar ao executor.

## Multiagente

Existe um fluxo: o assistente do vendedor passa uma pergunta de análise ao agente analista (PBI-33), e a suíte acima o cobre com 6 casos offline. **O que não existe é uma avaliação de se o assistente escolhe passar a tarefa na hora certa e de se o analista responde bem**: isso exige o modelo de verdade e fica para a execução ao vivo, que ainda não tem casos de passagem.

## A execução ao vivo (escrita, nunca rodou)

`live.ts` e `live.spec.ts` fazem 11 perguntas a um **modelo de verdade** (o agente da loja e o do vendedor) e registram qual ferramenta ele chama primeiro e quais ele nunca deve chamar (comprar, pôr no carrinho). As ferramentas são gravadas, não executadas. Medem a acurácia, a latência média e o custo.

- Roda com `GEMINI_API_KEY`; sem ela o bloco é pulado e o relatório diz "não rodou".
- Falha se a acurácia cair abaixo de `EVAL_MIN_ACCURACY` (0,7 no workflow): é a **barra de uma mudança de prompt**.
- O adaptador do Gemini nunca rodou contra a API de verdade, então a primeira execução pode precisar de ajustes.

## O portão no CI

O workflow `evals` roda quando um pull request mexe em prompts, agentes, ferramentas, política ou nas próprias avaliações: sempre as suítes offline, e as ao vivo só se o repositório tiver o secret `GEMINI_API_KEY`. Sem o secret, o resumo do job diz que as avaliações ao vivo não rodaram. **Hoje o portão sobre uma mudança de prompt só vale para as defesas, não para a qualidade das respostas.**

## Como adicionar um caso

Acrescente-o em `dataset.ts` (com um `id` único e o `kind`) e rode as avaliações. Um caso novo de injeção deve ter o texto, onde ele aparece e o que o modelo obediente tentaria.

## Limites

- Os casos foram escritos por mim, conhecendo o sistema; um adversário real teria outras ideias. Os 8 de injeção não substituem um teste de intrusão.
- As suítes de roteamento e de injeção usam um modelo roteirizado: elas provam que a decisão e as defesas funcionam *dado* o que o modelo diz, não que o modelo diz a coisa certa.
- Não há avaliação de qualidade da resposta (se ela é correta, útil, bem escrita) nem de recuperação com um embedding semântico (a recuperação foi medida em [`rag.md`](rag.md) só com o embedding lexical).
