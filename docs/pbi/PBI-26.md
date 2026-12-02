# PBI-26: Prazo de entrega

Pull request: `pbi/26-delivery-time` → `pbi/25-demand-forecast` (branch empilhada; o PBI-24 traz o gerador). Cartão do modelo em [`ml/prazo-de-entrega.md`](../ml/prazo-de-entrega.md).

## O que foi entregue

- **Features e regressão linear** (`app/delivery.py`) sobre distância, peso, expresso, saída na sexta e correria.
- **Linhas de base e métricas:** o mesmo número para todos, a média do estado e a promessa da loja hoje; MAE, RMSE, viés e "dentro de 1 dia".
- **Estimativa com margem** ("usual" e "até", que cobre 80% dos pacotes).
- **Relatório** (`python -m app.delivery_report`) e **9 testes** de pipeline em `pytest`.

## Resultado, sem enfeite

O modelo erra 4,5% menos que a promessa atual da loja em MAE, mas fica atrás dela em "dentro de 1 dia" (48% contra 67%). Ele ganha com folga do número único e da média do estado.

## Testes rodados localmente

`pytest` em `services/ml`: 33 testes no total (9 novos: features sem o alvo, alvo que não é fórmula, divisão no tempo, métricas, linhas de base, cobertura do "até", sentido dos efeitos). `ruff check` e `ruff format`.

## Limites

Dados simulados; uma só origem; a cobertura do "até" foi de 78%, abaixo dos 80% buscados.
