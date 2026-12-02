# Observabilidade das execuções

**Última atualização: 2026-12-01 (PBI-39).** Como seguir uma execução do começo ao fim: o ID de correlação (PBI-12), a visão passo a passo no admin e o envio opcional para um coletor OpenTelemetry. **Nada disto foi visto rodando com um coletor ou com dados de produção**: os testes usam dados montados à mão.

## O ID de correlação

Todo pedido recebe um `X-Correlation-Id` (ou aproveita o que chegou, se for um texto simples) que passa pelo BFF e pela API e vai para o log de auditoria, as chamadas ao modelo, os e-mails e os pagamentos. É a chave que junta tudo o que uma ação deixou.

## A visão passo a passo (`/<ADMIN_PATH>/traces`)

O admin tem a página **Executions**, com os pedidos mais recentes cujo trace foi guardado, e, ao abrir um, a execução em ordem de tempo:

| Linha | De onde vem | O que mostra |
|---|---|---|
| **request** | o trace (MongoDB) | o método, a rota, o status e o tempo |
| **model** | a tabela `LlmCall` | a chamada ao modelo: o propósito, o modelo, os tokens de entrada e saída, o custo, o tempo e se veio do cache |
| **tool** | o log de auditoria | a ferramenta chamada, o resultado (sucesso, falha, negada, aguardando aprovação), o papel, o agente, a **versão do prompt**, os parâmetros e o resultado já sem dados pessoais |
| **step** | o trace | os outros passos registrados no pedido |

Em cima, os totais: chamadas ao modelo, chamadas de ferramenta, tokens, custo e tempo no modelo. As chamadas ao modelo e às ferramentas vêm do **banco**, então continuam aparecendo depois que o trace expira (ele fica 30 dias no MongoDB, e só existe com `MONGO_URL`). A API: `GET /<ADMIN_PATH>/traces` e `GET /<ADMIN_PATH>/traces/:id`, só para `ADMIN`.

O que a tela **não** mostra: o texto do prompt nem o que a pessoa escreveu, porque nenhum dos dois é guardado (só o tamanho e o custo).

## OpenTelemetry (`OTEL_EXPORTER_OTLP_ENDPOINT`)

Com a variável definida (por exemplo `http://localhost:4318`), cada trace salvo também é enviado a um coletor no formato **OTLP/HTTP em JSON**: um span raiz para o pedido e um span filho para cada passo, com o tempo de um passo que sabe a sua duração. O ID do trace vem do ID de correlação, então tudo o que recebeu o mesmo `X-Correlation-Id` se acha pelo mesmo trace. O envio não é esperado e **nunca derruba o pedido**.

O formato é escrito à mão, **sem o SDK do OpenTelemetry**, para não somar uma dependência pesada. Isso o torna pequeno e testável, mas ele **nunca falou com um coletor de verdade**: o primeiro uso pode pedir ajustes.

## Limites

- **Langfuse não foi feito.** O backlog diz "OpenTelemetry e/ou Langfuse"; escolhi o OpenTelemetry. O Langfuse teria uma visão própria de prompts e custos que esta não tem.
- Sem `MONGO_URL` a lista de execuções fica vazia; a visão de uma execução ainda mostra as chamadas ao modelo e às ferramentas se o ID for conhecido (por exemplo, vindo do log de auditoria).
- Os passos do trace não têm tempo de término, só os do modelo têm; por isso a linha do tempo dos outros passos são instantes.
- A chamada ao modelo só é ligada ao pedido quando acontece dentro dele; uma execução em segundo plano (um job) não tem ID de correlação.
