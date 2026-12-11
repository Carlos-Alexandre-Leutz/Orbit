# PBI-81: Endurecimento da vitrine

Feito na branch `feat/storefront-hardening` → `staging`. Três ajustes que tornam a loja segura para um primeiro lojista real.

## Por que

Antes de vender, a vitrine tinha três furos: o público via produtos de uma loja ainda em rascunho (ou suspensa), um pedido que nunca era pago segurava o estoque para sempre, e o lojista só importava produtos por CSV, enquanto quase todo mundo tem uma planilha `.xlsx`.

## Como funciona

- **Rascunho e loja suspensa não vazam produtos.** A lista e o detalhe públicos de produto só devolvem produtos de loja aberta (publicada e não suspensa). O painel do lojista usa uma rota própria, `GET /products/mine` (só `SELLER`), que mostra tudo da loja dele, então ele continua vendo e editando os produtos de um rascunho. As ferramentas do chat do comprador também leem só a lista pública. A mensagem "A loja ainda não abriu / Esta loja está sendo montada" já existia e não mudou.
- **Pedido sem pagamento expira.** A cada hora a API cancela os pedidos em `PENDING_PAYMENT` mais velhos que `ORDER_UNPAID_HOURS` (24 por padrão; `0` desliga). Cada cancelamento passa por `cancel` como o próprio cliente, então as regras e a devolução de estoque são as mesmas de um cancelamento à mão. Um pedido que um pagamento atrasado acabou de mover para `PAID` é pulado, e um pagamento que chega depois do cancelamento é estornado pelo webhook. Um meio de pagamento lento (boleto, no futuro) pede um prazo maior.
- **Importar `.xlsx`.** O navegador do lojista lê a primeira aba da planilha (biblioteca `read-excel-file`) e a converte em CSV (`lib/spreadsheet.ts`), que passa pelas mesmas conferências do servidor que um CSV exportado. O servidor nunca abre uma planilha. Limite de 2 MB por arquivo, com mensagens próprias de erro nos dois idiomas.

## Critérios de aceite

1. A lista pública e o detalhe de produto não mostram nada de loja em rascunho ou suspensa; o painel do lojista continua mostrando.
2. Um pedido sem pagamento há mais de `ORDER_UNPAID_HOURS` é cancelado e o estoque volta.
3. Um `.xlsx` válido entra na mesma conferência por linha do CSV; um arquivo grande ou ilegível mostra o erro certo.

## Limites

- Quem é dono de uma loja em rascunho vê a vitrine pública dela **sem produtos** (a vitrine usa a lista pública). Os produtos aparecem no painel. Se isso incomodar, a vitrine do dono precisa usar `/products/mine`.
- A expiração é por intervalo de uma hora dentro do processo da API, sem fila: com mais de uma instância da API, todas rodam o job (o cancelamento é idempotente, então não duplica efeito).
- Não foi visto num navegador real: a importação de `.xlsx` com um arquivo de verdade e o painel com a rota nova.

## Uso de IA

Escrito com a IA (Claude Code) por pedido do dono, que escolheu o escopo. A IA propôs o desenho, escreveu o código e os testes (jest e vitest) e rodou os testes, o `tsc` e o lint dos arquivos alterados; o dono revisa e mergeia. A IA não conseguiu rodar o `pnpm build` local (o diretório `dist` pertence ao root nesta máquina), então o build ficou para o CI.
