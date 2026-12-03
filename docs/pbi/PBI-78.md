# PBI-78: Logs do admin

Pull request: `feat/admin-model-logs` → `staging`.

## Por que

No local e no QA o assistente do vendedor respondia "I could not answer right now". A causa só apareceu lendo a tabela `LlmCall` direto no banco (`Gemini call failed: fetch failed`). O dono precisa ver isso na própria área do admin, sem acesso ao banco nem aos logs do Render.

## O que foi entregue

- **API:** `GET <ADMIN_PATH>/logs/llm` (`LlmLogsService`, só `ADMIN`) devolve as chamadas mais recentes ao modelo (até 200, filtro opcional por `outcome`) e, para as últimas 24 horas, o total de chamadas e as falhas agrupadas por modelo e mensagem de erro.
- **BFF:** a mesma rota repassada no endereço secreto.
- **Web:** página "Logs" no menu do admin, com o resumo de erros, a tabela (horário, finalidade, modelo, resultado, tempo, tokens, erro) e o filtro "Failures only".
- Nenhum prompt nem texto de usuário aparece: só a mensagem de erro que a tabela `LlmCall` já guardava. Não há migração.

## Testes rodados localmente

API: 2 testes do `LlmLogsService`, `eslint` e `tsc`. O web e o BFF não foram compilados aqui (as dependências não estão instaladas na máquina); ficam para o CI. A página não foi vista num navegador.

## Limites

- Só mostra as chamadas ao modelo (`LlmCall`). Erros de outras partes da API continuam só nos logs do servidor.
- O resumo olha as últimas 24 horas e as 10 combinações de modelo e erro mais frequentes.
- A tabela `LlmCall` é limpa pela retenção; chamadas antigas somem.
