# Dados simulados

**Última atualização: 2026-12-01 (PBI-24).** **Todos os dados de aprendizado de máquina do Orbit são simulados.** O Orbit é um projeto de portfólio e não tem clientes: nenhuma venda, entrega ou pessoa aqui é real. O gerador está em `services/ml/app/synthetic.py`, e todo `DataFrame` que ele devolve carrega `attrs["simulated"] = True` e o aviso `SIMULATED_NOTICE`.

## Por que simular

Os modelos (previsão de demanda, prazo de entrega, risco de atraso) precisam de histórico, e uma loja nova não tem. Em vez de copiar dados de alguém, o gerador cria um mundo com regras conhecidas. Isso permite conferir se um modelo aprende o que existe e permite repetir o experimento: **a mesma semente dá sempre os mesmos dados**.

## O que o gerador faz

**Vendas diárias por produto** (`generate_sales`): a média de cada dia vem de um nível base, uma tendência (a loja cresce ou encolhe), o dia da semana (fim de semana vende mais), uma sazonalidade anual, a correria do fim de ano (a partir de 15 de novembro) e o efeito de promoções (de 3 a 10 dias, com desconto de 10% a 30%). Sobre essa média sorteia-se a venda do dia com uma distribuição binomial negativa, que tem mais variação do que a média, como a venda real. Por fim, **faltas de estoque** (atrasos de fornecimento de 2 a 7 dias) zeram as vendas daqueles dias, e ficam nos dados de propósito.

**Entregas** (`generate_deliveries`): o tempo em trânsito cresce com a distância até o estado, cai no envio expresso, cresce um pouco com o peso, sobe na correria do fim de ano, e um pacote que sai na sexta espera até segunda. Sobre isso há ruído multiplicativo e uma **cauda pesada**: em 6% dos pedidos o pacote atrasa de 3 a 8 dias, sem que nenhuma coluna avise. Os pedidos vêm de estados com distância real aproximada a partir de São Paulo, com mais pedidos dos estados próximos. A coluna `late` marca o trânsito acima do prazo que a loja prometeu (`promised_days`).

## O alvo nunca é uma fórmula das features

É a regra do projeto: um modelo não pode ler a resposta nas próprias entradas. O alvo (`units`, `transit_days`) é **sorteado** de um processo oculto com ruído; as features que o modelo recebe são colunas observáveis (calendário, promoção, distância, peso), e as defasagens de vendas são calculadas do passado, nunca do dia previsto. A função `check_no_formula` prova isso com três testes, que rodam em `services/ml/tests/test_synthetic.py`:

1. o alvo não está entre as features;
2. nenhuma feature isolada é quase a mesma coluna do alvo (correlação absoluta abaixo de 0,98);
3. um modelo flexível (gradiente boosting, validação cruzada em 3 partes) não reproduz o alvo com R² perto de 1 (abaixo de 0,97). Um alvo calculado a partir das features reprovaria aqui, e há um teste que mostra a função reprovando um alvo que é fórmula.

Medido com a semente padrão nas entregas (3.674 pedidos): maior correlação de uma feature com o alvo 0,69 e R² da validação cruzada 0,49. Há o que aprender, mas não tudo.

## Números da amostra padrão

Medidos em 2026-12-01 com `generate_sales()` (730 dias, 8 produtos, semente 7) e `generate_deliveries()` (semente 11):

| | Valor |
|---|---|
| Linhas de vendas | 5.840 |
| Média de unidades por produto e dia | 27,7 |
| Dias em promoção | 12,6% |
| Dias com falta de estoque | 2,0% |
| Pedidos de entrega | 3.674 |
| Dias em trânsito (média, mediana, máximo) | 4,96, 4, 23 |
| Entregas acima do prazo prometido | 35,5% |

## Limites

- É um mundo inventado: um bom resultado aqui **não** diz que o modelo funcionaria numa loja de verdade. A vantagem de um modelo sobre a linha de base nestes dados vale para estes dados.
- Os números de simulação (elasticidade, tamanho das promoções, cauda de atrasos) foram escolhidos por mim, não medidos em nenhuma loja.
- As distâncias dos estados são aproximadas e as entregas vêm de uma única origem.
