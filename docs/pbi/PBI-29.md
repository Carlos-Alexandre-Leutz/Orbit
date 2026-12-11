# PBI-29: Recomendação de reposição

Pull request: `pbi/29-restock` → `pbi/28-ml-tools` (branch empilhada: usa o cliente e as ferramentas de ML). Detalhes em [`ml/reposicao.md`](../ml/reposicao.md).

## O que foi entregue

- **Cálculo** do ponto de reposição, do estoque de segurança e da quantidade a pedir (`src/ml/restock.ts`), com 9 testes da fórmula.
- **`ml.recommend_restock`:** a ferramenta de leitura que une a previsão do modelo, o estoque e o que está pedido.
- **Pedidos de compra com aprovação humana:** `seller.create_purchase_order` (exige o cartão de aprovação do chat), `seller.list_purchase_orders`, a tabela `PurchaseOrder` e a migração `20261201120000_add_purchase_orders`.
- **Política v5** e agente do vendedor (prompt versão 3) com as três ferramentas.
- **O aviso de que é uma fórmula de negócio sobre previsões de um modelo** está no cartão ([`ml/reposicao.md`](../ml/reposicao.md)), na resposta da ferramenta e no prompt do agente.

## Para usar

Aplicar a migração (`prisma migrate deploy`), rodar o serviço de ML do PBI-27 e pôr `ML_URL` no `.env` da API. Sem a migração, criar um pedido de compra falha.

## Testes rodados localmente

API: 158 testes dos pacotes `ml`, `tools`, `policy` e `agents` (novos: a fórmula, as três ferramentas, a política v5). `prisma validate` aceita o schema. A migração é SQL escrito à mão e **não foi aplicada** em nenhum banco.

## Limites

Dados simulados; nunca rodou contra o serviço de ML; a migração não foi aplicada; sem preço de custo, mínimo do fornecedor nem recebimento do pedido.
