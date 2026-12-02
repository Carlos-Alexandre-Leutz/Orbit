# PBI-15: Redação de dados pessoais e retenção

Pull request: `pbi/15-pii-retention` → `staging`. Regras em [`privacidade-e-retencao.md`](../privacidade-e-retencao.md). Cobre a US-17 do [`01-requirements.md`](../01-requirements.md).

## O que foi entregue

- **Redator** (`privacy/redactor.ts`): e-mail, telefone, CPF, CNPJ, cartão (com soma de Luhn) e segredos viram uma etiqueta; campos com nome de segredo viram `[secret]`.
- **Logs:** `RedactingLogger` no `main.ts`.
- **Prompts:** o `LlmService` redige o que a pessoa digitou e o texto do sistema; resultados de ferramentas ficam como estão.
- **Auditoria e registro de chamadas:** `parameters`, `result` e `LlmCall.error` são redigidos antes de gravar.
- **Política de retenção** numa tabela só (`retention-policy.ts`) e **job de expiração** (`RetentionService`, diário, desliga com `RETENTION_JOB_HOURS=0`): contas de visitante, tokens de senha vencidos, execuções de ferramentas, aprovações decididas e chamadas ao modelo.

## Testes rodados localmente

`jest src/privacy`: 17 testes (padrões do redator com casos que **não** devem casar, logger, tabela de retenção e o job com Prisma simulado). Os pacotes `llm`, `tools`, `agents` e `auth` continuam passando (163 testes). Uma suíte falhou aqui só por ambiente (`audit.service.spec`, cliente Prisma antigo), e o `tsc`/`eslint` reclamam de tipos do Prisma pelo mesmo motivo; o CI roda com o cliente novo.

## Limites

- Os padrões não pegam nomes nem endereços em texto livre.
- O job nunca rodou contra um PostgreSQL de verdade: os testes simulam o Prisma.
- Os prazos (90, 180, 30 dias) são escolhas minhas; precisam da sua confirmação.
- Contas reais de cliente não expiram por inatividade.
