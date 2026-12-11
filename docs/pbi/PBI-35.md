# PBI-35: Fluxos e automações

Pull request: `pbi/35-workflows` → `pbi/33-analysis-agent` (branch empilhada: a política v9 herda a v8). Detalhes e limites em [`fluxos-e-automacoes.md`](../fluxos-e-automacoes.md).

## O que foi entregue

- **O motor de fluxos de vários passos:** guarda a execução depois de cada passo, para em uma aprovação sem falhar, falha com o nome do passo e não roda duas vezes um passo já feito.
- **O relatório semanal de vendas:** consulta, análise, rascunho e **aprovação antes do envio**, sem usar modelo.
- **Lembretes:** reposição, pedidos pagos parados e carrinhos abandonados, para o vendedor, no resumo diário e no relatório.
- **Agendar e aprovar automações pelo chat:** `workflow.run_now`, `automation.list`, `automation.schedule` e `automation.cancel`, um agendador que nunca envia por si e mostra os cartões de aprovação pendentes quando o chat abre.
- Tabelas `WorkflowRun` e `Automation` (migração `20261201150000`), política v9 e o prompt do vendedor na versão 7.

## Testes rodados localmente

API: suíte inteira, 608 testes passando (novos: o motor, o relatório e os lembretes, o cálculo da próxima execução, o serviço de fluxos, as ferramentas e o agendador); `tsc` e `eslint` limpos. Web: 89 testes (vitest) e `next build`. A migração não foi aplicada aqui; o CI a aplica num PostgreSQL novo.

## Limites

Só dois fluxos; o e-mail vai só ao vendedor; uma execução parada na aprovação não expira; nunca enviou e-mail real nem rodou num banco de verdade.
