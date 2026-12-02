# PBI-33: Agente de análise e passagem entre agentes

Pull request: `pbi/33-analysis-agent` → `pbi/34-long-term-memory` (branch empilhada: a política v8 herda a v7). Detalhes e limites em [`agente-de-analise.md`](../agente-de-analise.md).

## O que foi entregue

- **O agente de análise** (`analysis_agent`) com 11 ferramentas, todas de leitura, entre elas as de ML (previsão, reposição, prazo de entrega).
- **A passagem com contexto explícito** (`agent.handoff_analysis`): tarefa, até 5 produtos e um número de dias; o analista não recebe a conversa.
- **Privilégio mínimo por agente:** a lista do analista só tem leitura, não tem memória nem passagem, e é subconjunto da do vendedor; a política v8 limita a passagem por hora.
- **Prova de que não há laços:** o grafo de passagens não tem ciclo, a passagem não se aninha e um orçamento de passos corta uma análise que não para.
- **Avaliação multiagente:** 6 casos offline novos em `evals` (a suíte do PBI-38), que agora tem 59 casos, todos passando.

## Testes rodados localmente

API: 175 testes dos pacotes `agents`, `tools`, `policy` e `evals` (novos: privilégio mínimo, grafo sem ciclo, passagem recusada por dentro, corte no orçamento, o contexto explícito, a auditoria e a política v8). `tsc` e `eslint` limpos.

## Limites

Nada rodou com o modelo real; o analista roda dentro do mesmo pedido; o texto que ele devolve é dado para o assistente, não verdade.
