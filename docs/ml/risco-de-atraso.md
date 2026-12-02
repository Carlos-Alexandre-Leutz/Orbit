# Cartão do modelo: risco de atraso na entrega

**Última atualização: 2026-12-01 (PBI-30).** **Tudo foi medido em dados simulados** ([`dados-simulados.md`](dados-simulados.md)). O modelo de risco de falta de estoque, que o backlog marca como `[cut]`, **não foi construído**.

## O que ele faz

Dá a probabilidade, de 0 a 1, de um pacote chegar depois do prazo que a loja prometeu. Código: `services/ml/app/risk.py`; serviço: `POST /delivery/risk`.

## Como funciona

- **Modelo:** regressão logística (com padronização das colunas) sobre distância, peso, expresso, saída na sexta, correria de fim de ano e **os dias prometidos pela loja**, tudo conhecido na hora do pedido.
- **Alvo:** `late`, o trânsito acima do prometido. Ele é sorteado pelo gerador (a cauda de atrasos e o ruído), e um teste prova que não é fórmula das features.
- **Divisão no tempo:** os 25% mais recentes dos pedidos são o teste.
- **Limiar de aviso:** 0,4. Um pacote com risco igual ou acima dele é marcado como em risco.

## Contra o que foi comparado

A linha de base que não aprende: dar a todos a fração histórica de pacotes atrasados. Ela não ordena nada (ROC-AUC 0,5), então a comparação mede o quanto o modelo separa os pacotes de risco alto e baixo.

## Resultados (dados simulados, semente 11, 3.674 pedidos, 35,5% atrasados)

Reproduza com `python -m app.risk_report`. Treino antes de 2025-06-29 (2.751 pedidos), teste dali em diante (923).

| Modelo | ROC-AUC | Precisão | Revocação | Brier | Marcados |
|---|---|---|---|---|---|
| Regressão logística | 0,732 | 0,57 | 0,65 | 0,199 | 45% |
| Fração histórica de atrasos | 0,500 | 0,00 | 0,00 | 0,241 | 0% |

**Calibração** (no teste, por faixa de risco previsto):

| Risco previsto | Pacotes | Previsto (média) | Atrasados de fato |
|---|---|---|---|
| 0,0 a 0,2 | 150 | 14% | 16% |
| 0,2 a 0,4 | 358 | 29% | 29% |
| 0,4 a 0,6 | 269 | 48% | 48% |
| 0,6 a 0,8 | 135 | 69% | 71% |
| 0,8 a 1,0 | 11 | 84% | 100% |

A diferença média entre o previsto e o observado é de 1,1 ponto percentual.

## Onde ele é pior

- **O poder de separar é moderado** (ROC-AUC 0,73): com o limiar de 0,4 ele marca 45% dos pacotes, acerta 57% dos que marca e pega 65% dos atrasados. Uma parte dos atrasos vem de uma cauda sorteada que nenhuma coluna prevê.
- **A faixa acima de 0,8 tem só 11 pacotes**, então os 100% de atrasos observados ali não dizem muito.
- O limiar de 0,4 foi escolhido por mim e não otimizado; trocá-lo troca precisão por revocação.

## Limites

- **Dados simulados:** a boa calibração vale para este gerador, que tem uma relação simples entre as colunas e o atraso. Em dados reais a calibração precisaria ser conferida de novo.
- A promessa da loja é uma feature: o modelo mede o risco *dado* o prazo prometido, não decide o prazo.
- Sem o risco de falta de estoque (`[cut]`).
