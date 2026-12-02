# PBI-38: Conjunto de avaliação

Pull request: `pbi/38-evals` → `pbi/23-rag` (branch empilhada: as avaliações cobrem as ferramentas e a política das branches anteriores). Detalhes, resultado e limites em [`evals.md`](../evals.md).

## O que foi entregue

- **O conjunto de casos** (felizes, ambíguos e maliciosos): 13 de roteamento, 21 de ferramentas e parâmetros, 8 de injeção de prompt e 7 de memória, mais 11 perguntas para uma execução ao vivo.
- **As suítes offline** (`evals.spec.ts`): rodam sem modelo, em todo pull request, e os 49 casos passam.
- **A execução ao vivo** (`live.ts`, `live.spec.ts`): acurácia da escolha de ferramentas, latência e custo contra o modelo de verdade, **escrita e nunca rodada** (sem chave do Gemini).
- **O portão no CI:** o workflow `evals` roda quando se mexe em prompt, agente, ferramenta ou política; as suítes offline sempre, as ao vivo só com o secret.
- **O relatório** (`renderReport`): acurácia por suíte e por tipo de caso e, quando houver execução ao vivo, latência e custo.

## Resultado, sem enfeite

49 de 49 casos offline passam, mas eles medem **defesas e decisões**, não a qualidade de um modelo: o roteamento e a injeção usam um modelo roteirizado. Multiagente não se aplica (PBI-33 não existe). **Nenhum número de acurácia, custo ou latência de um modelo real foi medido.**

## Testes rodados localmente

`jest src/evals`: 4 testes (as suítes, a cobertura dos tipos de caso, os ids e ferramentas ideais, e uma verificação de que a avaliação pegaria uma regressão); o bloco ao vivo foi pulado. Prettier.

## Limites

Casos escritos por mim; o workflow `evals` nunca rodou no GitHub; o portão de uma mudança de prompt só vale para as defesas até haver chave do Gemini.
