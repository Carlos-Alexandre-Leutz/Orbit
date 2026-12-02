# Agente de análise e passagem entre agentes

**Última atualização: 2026-12-01 (PBI-33).** Como o assistente do vendedor passa uma pergunta que precisa de análise a um segundo agente, o analista, e o que o impede de fazer mal ou de entrar em laço. **Nada disto rodou com um modelo de verdade**: os testes usam um modelo roteirizado.

## Os agentes

| Agente | O que faz | Ferramentas |
|---|---|---|
| `seller_agent` | Conversa com o vendedor no painel, lê e muda a loja (cada mudança com aprovação). | As de leitura e de escrita do vendedor, a memória, o ML, a busca de conhecimento e **`agent.handoff_analysis`**. |
| `analysis_agent` | Recebe uma tarefa, lê a loja, calcula e devolve os achados. **Não muda nada.** | 11 ferramentas, **todas de leitura**: visão geral, produtos, pedidos, categorias, vendas, estoque, pedidos de compra, previsão de demanda, reposição, prazo de entrega e a busca de conhecimento. |

## A passagem (`agent.handoff_analysis`)

O assistente do vendedor chama a ferramenta com **uma tarefa** (de 5 a 500 caracteres), até **5 ids de produto** e um **número de dias** (1 a 90). É só isso que atravessa: **o analista não recebe a conversa**, nem a memória, nem o histórico; ele lê um resumo montado das três coisas (`Task: ... / Products to look at: ... / Period: ...`). O analista roda como **o mesmo vendedor, na mesma loja** (lida da conta, nunca da entrada), com o próprio prompt, um orçamento menor (5 passos e um teto de custo mais baixo) e as próprias chamadas de ferramenta registradas no log com `agent = analysis_agent`.

O que volta é o texto do analista, o estado, os passos e o custo; o assistente o reescreve para o vendedor. Se o analista sugere uma mudança, **quem a propõe é o assistente, com o cartão de aprovação**: o analista não pode.

A auditoria da passagem guarda o tamanho da tarefa, quantos produtos e dias, e o que o analista custou, **não o texto da tarefa**.

## Privilégio mínimo

- O analista só enxerga as ferramentas da sua lista (`ANALYSIS_TOOLS`): o laço recusa o nome de qualquer outra, mesmo que o modelo o peça.
- Todas são de leitura, sem aprovação e sem efeito colateral; **não tem memória, não tem escrita, não tem a ferramenta de passagem**.
- A lista do analista é **subconjunto** da do assistente do vendedor: ele nunca tem algo que o vendedor não tem. A política v8 limita a passagem a 20 por hora.

## Sem laços

Três travas, uma sobre a outra:
1. **O grafo não tem ciclo**: só o assistente do vendedor passa tarefas, só ao analista, e o analista não passa a ninguém (um teste percorre o grafo e prova que um ciclo seria detectado).
2. **A passagem não se aninha**: a ferramenta recusa quando já está dentro de uma análise (`handoffDepth`), mesmo que algum agente a tivesse.
3. **O orçamento de passos**: uma análise que nunca para é cortada no 5º passo; o teste mostra o corte com um modelo que chama ferramenta para sempre.

## Limites

- **Nenhuma avaliação com o modelo real**: não se mediu se o assistente passa a tarefa na hora certa nem se o analista responde bem. Só as defesas (privilégio, contexto, ciclo, orçamento) foram provadas.
- O analista roda **dentro do mesmo pedido**: o vendedor espera as chamadas do analista (até 5) antes da resposta, e o custo e a latência se somam.
- O texto do analista volta ao assistente como **dado**; um texto envenenado que o analista leia (numa descrição de produto) pode influenciar o que ele escreve. A defesa é o assistente não ter mais poder do que já tinha e toda mudança passar pela aprovação.
