# Cartão do modelo: prazo de entrega

**Última atualização: 2026-12-01 (PBI-26).** **Tudo foi medido em dados simulados** ([`dados-simulados.md`](dados-simulados.md)): o resultado vale para o mundo inventado.

## O que ele faz

Estima quantos dias um pacote passa em trânsito, a partir de para onde vai e do que leva. O prazo que o cliente vê soma os dias de preparo da loja (`handlingDays`) a esse trânsito. Código: `services/ml/app/delivery.py`.

## Como funciona

- **Modelo:** regressão linear sobre `distance_km`, `log_distance`, `weight_kg`, `express`, saída numa sexta ou depois (`friday`) e correria de fim de ano (`rush`). Tudo é conhecido na hora do pedido.
- **Estimativa com margem:** além do número usual, o modelo devolve um "até" (`transit_days_upper`): o usual mais a margem que cobre 80% dos pacotes de treino (0,90 dia na amostra padrão).
- **Divisão no tempo:** os pedidos mais recentes (25%) são o teste. O alvo (`transit_days`) e a promessa da loja (`promised_days`) nunca entram como feature, e um teste confere que o alvo não é fórmula das features.

## Contra o que foi comparado

Uma linha de base que não aprende nada: o mesmo número para todos (a média do treino); a **média do estado de destino**; e **a promessa que a loja faz hoje** (`promised_days`, uma regra por distância).

## Resultados (dados simulados, semente 11, 3.674 pedidos)

Reproduza com `python -m app.delivery_report` em `services/ml`. Treino antes de 2025-06-29 (2.751 pedidos), teste dali em diante (923).

| Modelo | MAE (dias) | RMSE (dias) | Viés (dias) | Dentro de 1 dia |
|---|---|---|---|---|
| Regressão linear | 1,48 | 2,14 | -0,03 | 48% |
| Mesmo número para todos | 2,33 | 3,14 | -0,21 | 28% |
| Média do estado | 1,62 | 2,36 | -0,25 | 46% |
| Promessa da loja hoje | 1,54 | 2,42 | -0,63 | 67% |

O "até" cobre 78% dos pacotes de teste (mirava 80%).

## Onde ele é pior

- **O ganho sobre a promessa atual da loja é pequeno:** o MAE do modelo é 4,5% menor (1,48 contra 1,54 dia). Em **"dentro de 1 dia" a promessa ganha** (67% contra 48%): ela é uma regra que sempre arredonda para cima, então erra por um número inteiro pequeno com mais frequência, enquanto o modelo erra por frações.
- **O viés da promessa é de -0,63 dia** (ela costuma prometer menos do que o pacote leva); o do modelo é praticamente zero. Se o que importa é não prometer a menos, o modelo ajuda; se é acertar o dia exato, a regra atual vai bem.
- **A cauda de atrasos** (6% dos pedidos, de 3 a 8 dias a mais) não é prevista por nenhuma coluna. O RMSE de 2,14 dias vem em boa parte dela.

## Limites

- **Dados simulados:** o efeito de distância, expresso e correria é o que escrevi no gerador. O modelo é linear e o gerador também é aproximadamente linear na distância, então este teste é favorável a ele.
- Uma única origem (São Paulo) e 16 estados; não há transportadora, CEP nem feriados.
- O "até" foi calibrado no treino; em dados novos a cobertura pode ser diferente (aqui foi 78% contra a meta de 80%).
