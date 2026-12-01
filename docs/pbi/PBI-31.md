# PBI-31: Ciclo de vida dos modelos

Pull request: `pbi/31-model-lifecycle` → `pbi/30-delay-risk` (branch empilhada). Detalhes em [`ml/ciclo-de-vida-dos-modelos.md`](../ml/ciclo-de-vida-dos-modelos.md).

## O que foi entregue

- **Portão no CI** (`python -m app.gate`, novo passo do check `python`): bloqueia um modelo que não ganha da linha de base ou que perde skill para a referência (`metrics/reference.json`, versionada).
- **Retreino semanal com relatório e aprovação:** o workflow `ml-retrain` treina um candidato em dados simulados novos, passa pelo portão e publica o relatório; **não promove**. A promoção é `python -m app.promote ... --approved-by NOME`, e o serviço passa a servir a versão promovida.
- **Monitoramento de desvio** (`app/drift.py`): PSI por feature, com leitura estável, moderado ou significativo, no relatório semanal.
- **Relatório de métricas contra a linha de base:** [`ml/relatorio-de-metricas.md`](../ml/relatorio-de-metricas.md).

## Testes rodados localmente

`pytest` em `services/ml`: 66 testes (14 novos: skill, portão que passa e que bloqueia, referência, PSI, desvio por feature, promoção que exige uma pessoa e uma versão real, o serviço servindo a promovida, o portão contra a referência gravada e contra uma barra elevada). `python -m app.gate` sai com 0. `ruff check` e `ruff format`.

## Limites

- O retreino é uma simulação sobre dados simulados; o workflow semanal só roda a partir da `main` e nunca rodou.
- A tolerância do portão (0,05 de skill) é escolha minha; a referência é a de hoje.
- Promoção é manual; não há aprovação dentro do GitHub.
