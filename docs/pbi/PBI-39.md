# PBI-39: Observabilidade das chamadas ao modelo

Pull request: `pbi/39-llm-observability` → `staging`. Detalhes e limites em [`observabilidade.md`](../observabilidade.md).

## O que foi entregue

- **Visão passo a passo de uma execução** no admin (`/<ADMIN_PATH>/traces`): o pedido, as chamadas ao modelo (tokens, custo, tempo), as chamadas de ferramenta (agente, versão do prompt, resultado) e os totais, em ordem de tempo; a lista dos pedidos mais recentes. A API ganhou `GET /<ADMIN_PATH>/traces` e `/traces/:id` (só `ADMIN`), e o BFF as repassa.
- **OpenTelemetry:** com `OTEL_EXPORTER_OTLP_ENDPOINT`, cada trace salvo também vai para um coletor em OTLP/HTTP JSON (um span raiz e um span por passo), sem o SDK e sem nunca falhar o pedido.
- O `TraceStore` ganhou `find` e `recent`, e um `InMemoryTraceStore` para testes.

## Resultado, sem enfeite

A visão e o formato OTLP foram testados com dados montados à mão. **Nada rodou contra um coletor real nem contra o MongoDB**, e o Langfuse não foi feito.

## Testes rodados localmente

API: 15 testes dos pacotes `observability` e `correlation` (OTLP: raiz e filhos, tempo, erro, ids estáveis, envio que pode falhar; a visão: ordem, sem duplicar a chamada ao modelo, totais, trace expirado, lista). Web: `tsc`, `eslint` e `next build`. BFF: `tsc`.

## Limites

Sem Langfuse; o coletor nunca foi usado; sem MongoDB a lista de execuções fica vazia.
