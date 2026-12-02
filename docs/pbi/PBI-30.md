# PBI-30: Modelos logísticos

Pull request: `pbi/30-delay-risk` → `pbi/27-ml-service` (branch empilhada). Cartão do modelo em [`ml/risco-de-atraso.md`](../ml/risco-de-atraso.md).

## O que foi entregue

- **Risco de atraso na entrega** (`app/risk.py`): regressão logística que dá a probabilidade de o pacote passar do prazo prometido.
- **Métricas:** ROC-AUC, precisão, revocação, Brier e uma **tabela de calibração** por faixa de risco, contra a linha de base da fração histórica (`python -m app.risk_report`).
- **No serviço:** o modelo é treinado e salvo como os outros (`delay_risk`), e `POST /delivery/risk` devolve a probabilidade e se passa do limiar.
- **Não construído:** o modelo de risco de falta de estoque, marcado `[cut]` no backlog.

## Resultado, sem enfeite

ROC-AUC 0,73, bem calibrado no teste (diferença média de 1,1 ponto), mas o poder de separar é moderado: com o limiar 0,4 marca 45% dos pacotes, 57% de precisão e 65% de revocação. A faixa de risco mais alto tem só 11 pacotes.

## Testes rodados localmente

`pytest` em `services/ml`: 52 testes (9 novos: sem vazamento, probabilidades de 0 a 1, métricas em caso pequeno, ordenação contra a linha de base, calibração, o endpoint). `ruff check` e `ruff format`.

## Limites

Dados simulados; limiar não otimizado; risco de falta de estoque não feito.
