# PBI-25: Previsão de demanda

Pull request: `pbi/25-demand-forecast` → `pbi/24-synthetic-data` (a branch do PBI-24, que traz o gerador). Cartão do modelo e medidas em [`ml/previsao-de-demanda.md`](../ml/previsao-de-demanda.md).

## O que foi entregue

- **Features** (`app/features.py`): defasagens, médias móveis, calendário, promoção e tendência, todas conhecidas na véspera; um teste prova que o futuro não vaza para elas.
- **Modelo e linhas de base** (`app/forecast.py`): regressão linear sobre `log1p(unidades)` contra ontem, mesmo dia da semana passada e média de 7 dias.
- **Divisão no tempo e validação cruzada em série temporal** (cinco janelas que crescem), com dias de falta de estoque fora.
- **Relatório** de MAE, RMSE e MAPE contra a linha de base (`python -m app.forecast_report`).
- **Notebook de exploração** (`notebooks/forecast_exploration.ipynb`), sem saídas salvas.
- **Previsão de vários dias** (`forecast`) para o serviço do PBI-27 usar.

## Resultado, sem enfeite

No teste final o modelo erra 15% menos que a melhor linha de base, mas na validação cruzada ele vence em 3 de 5 janelas e erra 7% menos na média. O cartão do modelo mostra onde ele é pior.

## Testes rodados localmente

`pytest` em `services/ml`: 24 testes no total (10 novos: ausência de vazamento, divisão no tempo, métricas, linhas de base, validação cruzada, previsão). `ruff check` e `ruff format`.

## Limites

Dados simulados; o erro por horizonte não foi medido; o notebook não foi executado aqui.
