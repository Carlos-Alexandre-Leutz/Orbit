# PBI-16: Evidência exportável

Pull request: `pbi/16-exportable-evidence` → `staging`. Cobre a US-16 do [`01-requirements.md`](../01-requirements.md).

## O que foi entregue

- **Consulta** (`GET /<ADMIN_PATH>/audit`, só `ADMIN`): filtra por pedido (o `orderId` gravado nos parâmetros ou no resultado), por usuário (quem agiu **ou** quem aprovou), por ferramenta e por período, mais recente primeiro, com paginação por cursor (até 200 por página).
- **Exportação** (`GET /<ADMIN_PATH>/audit/export?format=json|csv`): a mesma consulta como arquivo, mais antigo primeiro, até 5.000 linhas (o cabeçalho `X-Audit-Truncated` avisa quando cortou). No CSV, uma célula que começa com `=`, `+`, `-` ou `@` ganha um apóstrofo, para a planilha não executá-la como fórmula.
- **Exportar também é auditado:** cada exportação grava uma entrada `admin.audit_export` com os filtros e quantas linhas saíram.
- **Página do admin** em `/<ADMIN_PATH>/audit`: filtros, tabela, "entradas mais antigas" e botões de CSV e JSON. O download passa por uma rota do web que leva o token da sessão.
- **Amostra** em [`evidence/amostra-trilha-de-auditoria.md`](../evidence/amostra-trilha-de-auditoria.md).

## Testes rodados localmente

API: 8 testes novos (filtros, paginação, corte, CSV com aspas e fórmulas). Web: 89 (vitest), `tsc`, `next build`. BFF compila. A página e o download não foram vistos num navegador, e a consulta nunca rodou contra um PostgreSQL de verdade (o filtro por `orderId` usa o caminho JSON do Prisma).

## Limites

- A amostra publicada é **inventada**, escrita à mão: serve para mostrar o formato e deve ser trocada por uma trilha real.
- Só os passos que passam por uma ferramenta ou por uma aprovação entram no log. Uma compra feita pelo carrinho, sem agente, **não** deixa linha no log de auditoria, então a consulta por pedido só acha o que um agente ou um administrador fez com ele.
- A página mostra um resumo curto dos parâmetros e do resultado; o conteúdo inteiro está no arquivo exportado.
