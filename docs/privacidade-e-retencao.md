# Privacidade e retenção

**Última atualização: 2026-12-01 (PBI-15).** O que o Orbit faz para que dados pessoais não vazem para logs e prompts, e por quanto tempo guarda cada tipo de dado. As regras de retenção estão numa tabela só, em `apps/api-tasks/src/privacy/retention-policy.ts`; este documento descreve a mesma tabela.

## Redação de dados pessoais

O redator (`privacy/redactor.ts`) troca por uma etiqueta o que parece e-mail, telefone, CPF, CNPJ, número de cartão (só com soma de Luhn válida) e segredos (token Bearer, JWT, chaves `sk_`, `AIza`, `APP_USR-`). São padrões simples e testáveis, não um modelo: não vazam o texto para terceiros, mas **não pegam nomes nem endereços em texto livre**.

| Onde | O que acontece |
|---|---|
| Logs | O `RedactingLogger` (em `main.ts`) redige toda mensagem e todo valor extra antes do console. Erros de provedor e de e-mail costumam repetir o endereço ou o token recebidos. |
| Prompts | O `LlmService` redige o que a pessoa digitou e o texto do sistema antes de chamar o modelo e antes de calcular a chave do cache. **Resultados de ferramentas ficam como estão** (vêm embrulhados em `<tool_result>`): eles trazem o que a loja já mostra a qualquer um, como o e-mail de contato, que o assistente precisa poder responder. |
| Log de auditoria | O `AuditService` redige `parameters` e `result` antes de gravar, e troca campos com nome de segredo (`password`, `token`, `cardToken`, `credentials`...) por `[secret]`. O log só aceita inserção (ADR-010), então o dado tem de sair **antes**. |
| Registro de chamadas ao modelo | O texto de erro (`LlmCall.error`) é redigido. Nenhum prompt é guardado, só tamanho, custo e tempo. |

## Retenção por tipo de dado

| Dado | Regra | Dias | Variável |
|---|---|---|---|
| Contas de visitante sem pedido | apagar quando `expiresAt` passa (24 horas) | — | — |
| Tokens de recuperação de senha vencidos | limpar | 0 | — |
| Registros de execução de ferramentas (idempotência) | apagar os concluídos ou falhos | 90 | `RETENTION_TOOL_RUN_DAYS` |
| Aprovações já decididas ou vencidas (com a entrada da chamada, que pode ter endereço) | apagar | 180 | `RETENTION_APPROVAL_DAYS` |
| Registros de chamadas ao modelo | apagar | 90 | `RETENTION_LLM_CALL_DAYS` |
| Visitas a páginas de produto de quem está conectado (alimentam o "Para você" daquela loja) | apagar; também apagadas quando a pessoa desliga a personalização ou apaga a conta | 90 | `RETENTION_PRODUCT_VIEW_DAYS` |
| Conversas com o agente | TTL do MongoDB | 30 | `CONVERSATION_TTL_DAYS` |
| Log de auditoria | **guardar** (só inserção, dados já redigidos) | — | — |
| Pedidos, endereços usados e notas | **guardar**: são registro fiscal e de venda; apagar a conta de quem comprou anonimiza, não apaga o pedido | — | — |

## O job de expiração

`RetentionService.run()` aplica as regras acima. Roda sozinho uma vez por dia (`RETENTION_JOB_HOURS`, padrão 24; `0` desliga) e uma vez, um minuto depois de a API subir. Cada passo só remove o que já passou da data, então rodar duas vezes, ou de dois servidores ao mesmo tempo, não faz mal. Uma execução ainda em andamento (`STARTED`) e uma aprovação ainda pendente nunca são removidas. O resultado vai para o log (`Retention run: {...}`).

## Limites

- Nomes e endereços em texto livre não são detectados; por isso as ferramentas escolhem o que mandam ao log (`auditInput`, `auditOutput`) e deixam nome, endereço e texto livre de fora.
- A conta de um **visitante** some em 24 horas, mas os pedidos de uma conta de cliente comum ficam: não há ainda um prazo de inatividade para contas reais.
- O job roda dentro da API. Com várias instâncias, todas rodam; é seguro, mas redundante.
- Os números (90, 180, 30 dias) são escolhas minhas, não uma exigência legal; o dono deve confirmá-los, de preferência com um advogado.
