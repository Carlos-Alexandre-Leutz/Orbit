# Recomendação de reposição de estoque

**Última atualização: 2026-12-01 (PBI-29).** **Isto é uma fórmula de negócio em cima da previsão de um modelo, não um modelo.** O que o modelo traz é a previsão de demanda diária (o cartão `previsao-de-demanda.md`, na branch do PBI-25), treinada em dados simulados; o resto é aritmética que uma pessoa confere.

## A fórmula (`apps/api-tasks/src/ml/restock.ts`)

| Valor | Como é calculado |
|---|---|
| Demanda média diária | a média da previsão sobre o prazo de entrega do fornecedor (*lead time*) |
| Estoque de segurança | `z × σ × √lead time`, onde σ é o desvio-padrão das vendas diárias dos últimos 60 dias e `z` vem do nível de serviço (0,90 → 1,2816; 0,95 → 1,6449; 0,99 → 2,3263) |
| Ponto de reposição | `demanda média × lead time + estoque de segurança` |
| Posição de estoque | o que há na loja mais o que já está pedido |
| Quantidade a pedir | zero se a posição está acima do ponto; senão, o que cobre o lead time mais 7 dias de revisão, mais o estoque de segurança, menos a posição (nunca negativa) |

O nível de serviço é a parcela dos prazos de reposição que a loja quer atravessar sem faltar produto. O padrão é 0,95 e o lead time padrão é 7 dias (de 1 a 21, porque a previsão olha no máximo 28 dias à frente).

## As ferramentas do assistente do vendedor

- **`ml.recommend_restock`** (leitura): monta a série de vendas do produto, pede a previsão ao serviço de ML, soma o que já está pedido e devolve os números e a versão do modelo, com o aviso de que é uma fórmula sobre um modelo treinado em dados simulados. Sem histórico suficiente (menos de 20 unidades em 120 dias) ou com o serviço fora do ar, diz isso e **não inventa um número**.
- **`seller.create_purchase_order`** (escrita, **exige a aprovação do vendedor** no cartão do chat): registra um pedido de compra de um produto, com a quantidade, o prazo e uma nota. **O Orbit só guarda o registro e o conta como estoque pedido; não o envia ao fornecedor.**
- **`seller.list_purchase_orders`** (leitura): os pedidos de compra abertos da loja.

A política v5 lista as três para o vendedor. A tabela nova (`PurchaseOrder`) vem da migração `20261201120000_add_purchase_orders`, que o dono precisa aplicar no banco; ainda não foi.

## Limites

- **Dados simulados** por trás da previsão: o número é uma estimativa, não uma promessa.
- O σ usa as vendas diárias recentes, que incluem os dias de falta de estoque (vendas zero) e tendência, então o estoque de segurança pode sair maior do que o necessário.
- A fórmula supõe um lead time fixo e conhecido; o fornecedor real varia.
- Não há preço de custo, quantidade mínima do fornecedor nem recebimento do pedido (o status `RECEIVED` existe no banco, mas nada o usa ainda).
- A fórmula e as ferramentas foram testadas com respostas simuladas do serviço de ML; nunca rodaram contra ele.
