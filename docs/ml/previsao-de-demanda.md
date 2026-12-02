# Cartão do modelo: previsão de demanda

**Última atualização: 2026-12-01 (PBI-25).** Modelo, dados e medidas. **Tudo foi medido em dados simulados** ([`dados-simulados.md`](dados-simulados.md)): o resultado vale para o mundo inventado, não diz como o modelo se sairia numa loja de verdade.

## O que ele faz

Prevê as unidades que um produto vende num dia, a partir das vendas recentes do próprio produto e do calendário. Código: `services/ml/app/features.py` e `forecast.py`.

## Como funciona

- **Modelo:** regressão linear sobre `log1p(unidades)`. O logaritmo faz os efeitos que se multiplicam nas vendas (dia da semana, promoção, estação) somarem, e um modelo linear os aproveita.
- **Features** (todas conhecidas na véspera): vendas de 1, 7 e 14 dias atrás, médias móveis de 7 e 28 dias que terminam no dia anterior, dia da semana, posição no ano, correria de fim de ano, promoção e desconto planejados e uma tendência. Nada vem do dia previsto nem do futuro, e um teste prova isso: mudar as vendas do futuro não mexe nas features dos dias anteriores.
- **Dias com falta de estoque** ficam fora do treino e da avaliação: o produto não podia vender, e o número não diz nada sobre a demanda.
- **Previsão de vários dias** (`forecast`): um dia de cada vez, e cada previsão vira a defasagem do dia seguinte. O erro cresce com o horizonte; **ele não foi medido por horizonte**, só o erro de um dia à frente.

## Contra o que foi comparado

Três linhas de base que não aprendem nada: ontem, o mesmo dia da semana passada e a média dos últimos 7 dias.

## Resultados (dados simulados, semente 7, 8 produtos, 730 dias)

Reproduza com `python -m app.forecast_report` em `services/ml`.

**Teste no tempo** (treino antes de 2025-07-08, 4.122 produtos-dia; teste dali em diante, 1.379 produtos-dia):

| Modelo | MAE | RMSE | MAPE % |
|---|---|---|---|
| Regressão linear | 9,56 | 12,83 | 32,8 |
| Ontem | 13,12 | 17,59 | 47,4 |
| Mesmo dia da semana passada | 14,67 | 19,98 | 52,1 |
| Média de 7 dias | 11,31 | 15,11 | 41,7 |

O MAE do modelo é 15,4% menor que o da melhor linha de base (média de 7 dias). A MAPE só conta dias com venda, porque divide pelo valor real.

**Validação cruzada em série temporal** (5 janelas que crescem, MAE):

| Janela | Modelo | Melhor linha de base |
|---|---|---|
| 1 | 10,17 | 9,52 |
| 2 | 9,65 | 10,57 |
| 3 | 8,50 | 8,19 |
| 4 | 8,49 | 9,93 |
| 5 | 9,74 | 11,67 |

O modelo vence em 3 das 5 janelas; o MAE médio é 9,31 contra 9,98 da melhor linha de base (7% menor).

## Onde ele é pior

- **Nas janelas 1 e 3 da validação cruzada, a média de 7 dias é melhor.** A vantagem de 15% no teste final é maior do que a média das janelas (7%): o teste final favorece o modelo, e o número mais honesto é o da validação cruzada.
- **O erro ainda é grande:** um MAPE de 33% no teste. Boa parte é ruído que o gerador sorteia e que nenhum modelo prevê.
- Os produtos de venda baixa (P008, 5 unidades de erro) vão melhor em valor absoluto, e os de venda alta (P001, P007, perto de 13) têm o maior erro absoluto; o modelo ganha da média de 7 dias em todos os 8 no teste final.

## Limites

- **Dados simulados:** a sazonalidade e as promoções que o modelo aprende foram escritas por mim no gerador.
- Só vendas diárias por produto; nada de preço de concorrente, clima ou campanhas além da promoção.
- Sem produto novo: precisa de 28 dias de histórico.
- A exploração em notebook (`services/ml/notebooks/forecast_exploration.ipynb`) foi escrito sem saídas salvas e não foi executado aqui; os números deste cartão vêm do relatório em texto.
