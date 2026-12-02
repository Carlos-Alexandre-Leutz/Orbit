# Fluxos e automações

**Última atualização: 2026-12-01 (PBI-35).** Como o Orbit monta um relatório da loja, o propõe ao vendedor e só o envia depois da aprovação, e como o vendedor agenda isso para acontecer sozinho. **Nenhum modelo é usado nos fluxos**: são consultas e aritmética, então rodar um fluxo não custa nada de modelo. Nada disto foi visto numa tela nem enviou um e-mail de verdade.

## O motor (`workflows/engine.ts`)

Um fluxo é uma lista de passos. O motor roda os passos em ordem e **guarda a execução depois de cada um** (`WorkflowRun`: o passo atual, a saída de cada passo e o estado). Um passo pode **parar a execução para esperar uma aprovação** (não é falha). Um passo que dá erro **falha a execução** com o nome do passo e a mensagem, e os passos seguintes não rodam. Um passo que já rodou não roda de novo se a execução for retomada. O motor não sabe nada de relatório nem de e-mail.

## O relatório semanal e o resumo diário

Os dois são os mesmos cinco passos; só muda o texto:

| Passo | O que faz |
|---|---|
| **query** | Lê do banco: vendas dos últimos 14 dias, produtos mais vendidos, estoque com os dias que ele dura no ritmo recente, pedidos pagos que esperam envio e carrinhos com itens parados. Só da loja do vendedor. |
| **analyze** | Aritmética simples: os últimos 7 dias contra os 7 anteriores, o produto mais vendido e os lembretes. |
| **draft** | Escreve a mensagem (assunto e texto). |
| **send** | Propõe `workflow.send_report`, e a execução **espera** o vendedor aprovar a mensagem exata. |

**Lembretes** (no relatório semanal e no resumo diário): reposição de produtos esgotados ou que acabam em menos de 7 dias; pedidos **pagos há 3 dias ou mais e ainda não enviados**; carrinhos com itens **parados há um dia ou mais**, com o valor. São lembretes **para o vendedor**: o Orbit não manda nada a clientes (a recuperação de carrinho por WhatsApp é o épico E13, parado).

## Aprovação, agendamento e o chat

- **`workflow.run_now`:** monta o relatório agora e mostra o cartão de aprovação no chat; não pede aprovação própria, porque só prepara o rascunho.
- **`workflow.send_report`:** manda o e-mail ao **próprio e-mail do vendedor**, só depois da aprovação, e conclui a execução. O cartão mostra o assunto e o começo do texto.
- **`automation.schedule`** (aprovação): agenda um relatório semanal (dia da semana e hora em UTC) ou um resumo diário (só a hora). Até **3** automações por vendedor. **`automation.cancel`** (aprovação) e **`automation.list`** completam.
- **O agendador** olha a cada 5 minutos (`AUTOMATION_TICK_MINUTES`, `0` desliga) as automações vencidas, **avança o próximo horário antes de iniciar** (num único `UPDATE` que cita o valor antigo, então dois servidores ou dois ciclos não iniciam a mesma) e inicia a execução. **Ela termina esperando a aprovação: o agendador nunca envia nada.**
- Um cartão de uma execução agendada aparece no chat do painel **ao abrir o chat** (a lista de aprovações pendentes), mesmo que o vendedor não tenha pedido nada naquela conversa.

A política v9 lista as ferramentas para o vendedor, com aprovação em enviar, agendar e cancelar. As tabelas `WorkflowRun` e `Automation` vêm da migração `20261201150000_add_workflows`, que o dono precisa aplicar.

## Limites

- **Só dois fluxos** (relatório semanal e resumo diário), com texto em inglês e valores em dólar; não há fluxo de "carrinho abandonado" ou "pedido parado" que escreva a um cliente.
- O e-mail vai só ao vendedor, pelo transporte de e-mail do projeto, que no QA ainda é só texto.
- Uma execução que fica esperando a aprovação para sempre **não expira**: o cartão de aprovação expira (24 horas), mas a execução continua como `WAITING_APPROVAL`.
- O agendador roda dentro da API: se ela estiver fora do ar no horário, a automação roda no próximo ciclo depois que voltar (atrasada, não perdida).
- Nunca rodou contra um PostgreSQL de verdade, nem enviou e-mail real.
