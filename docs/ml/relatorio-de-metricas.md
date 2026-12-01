# Relatório de métricas contra a linha de base

**Última atualização: 2026-12-01 (PBI-31).** O resumo dos três modelos, medido em **dados simulados** ([`dados-simulados.md`](dados-simulados.md)), com os números do `metrics/reference.json`. Reproduza com `python -m app.gate` em `services/ml`. A tabela completa de cada modelo está no seu cartão.

| Modelo | Métrica | Modelo | Melhor linha de base | Skill | Cartão |
|---|---|---|---|---|---|
| Previsão de demanda | MAE (unidades) | 9,56 | 11,31 (média de 7 dias) | 0,154 | [`previsao-de-demanda.md`](previsao-de-demanda.md) |
| Prazo de entrega | MAE (dias) | 1,48 | 1,54 (a promessa da loja) | 0,045 | [`prazo-de-entrega.md`](prazo-de-entrega.md) |
| Risco de atraso | ROC-AUC | 0,732 | 0,500 (fração histórica) | 0,465 | [`risco-de-atraso.md`](risco-de-atraso.md) |

## Como ler

- **Os três ganham da linha de base**, mas por margens bem diferentes: o prazo de entrega ganha só 4,5% da promessa que a loja já faz (e perde nela em "dentro de 1 dia"), a demanda ganha 15% no teste final (e só 7% na média da validação cruzada, vencendo 3 de 5 janelas), e o risco de atraso separa bem os pacotes (a linha de base não ordena nada).
- A **skill** é o ganho sobre a linha de base e é o número que o portão do CI vigia.
- Um modelo que não ganhasse seria reportado aqui do mesmo jeito.

## Limites

Todos os números valem para o mundo simulado, onde as relações entre as colunas e o alvo foram escritas por mim. Eles mostram que o pipeline funciona, não que os modelos funcionariam numa loja de verdade.
