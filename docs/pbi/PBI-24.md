# PBI-24: Dados simulados

Pull request: `pbi/24-synthetic-data` → `staging`. Detalhes em [`ml/dados-simulados.md`](../ml/dados-simulados.md).

## O que foi entregue

- **Gerador** (`services/ml/app/synthetic.py`): vendas diárias por produto com tendência, dia da semana, sazonalidade anual, correria de fim de ano, promoções, ruído e faltas de estoque; entregas com distância, peso, expresso, sexta-feira, correria e cauda pesada de atrasos. A mesma semente dá os mesmos dados (`data_hash` prova).
- **Aviso de dados simulados:** todo `DataFrame` leva `attrs["simulated"]` e o aviso; a documentação diz que nada é real.
- **Garantia de que o alvo não é fórmula das features:** `check_no_formula`, com três testes (alvo fora das features, correlação máxima, R² de validação cruzada) e um teste que mostra a função reprovando um alvo que é fórmula.
- As dependências do serviço (`numpy`, `pandas`, `scikit-learn`, `joblib`) entram no `requirements.txt`.

## Testes rodados localmente

`pytest` em `services/ml`: 14 testes (semente, formato, fim de semana, correria de dezembro, promoção, ruído, falta de estoque, distância e cauda de atrasos, e os testes de fórmula). `ruff check` e `ruff format` no serviço.

## Limites

- Os dados são inventados: o que for medido sobre eles não vale como desempenho real.
- A imagem do Docker do serviço ficou maior (pandas e scikit-learn); o build não foi feito aqui, o CI o roda.
