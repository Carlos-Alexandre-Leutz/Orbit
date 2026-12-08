# PBI-85: Comprar agora

Branch: `pbi/85-buy-now` → `staging` (um PR só). A branch sai da do PBI-84, que sai da do PBI-83; os PRs anteriores precisam ser mergeados antes. Plano: [`ideas/produtos-em-destaque.md`](../ideas/produtos-em-destaque.md).

## O que entrega

Na página do produto, ao lado de "Adicionar ao carrinho", o botão **Comprar agora** leva ao checkout **só com aquele produto** (na quantidade escolhida). O carrinho **não é tocado**: o que já estava nele continua lá, e o item comprado agora não entra nele.

## Como funciona

- **Web:** o botão leva a `/<loja>/checkout?buyNow=<id>&quantity=<n>`. Sem sessão, o login volta para esse mesmo endereço. O checkout mostra só aquele produto e o aviso "O seu carrinho continua como está"; um produto que sumiu, é de outra loja ou não tem estoque mostra "nada para pedir". Ao fazer o pedido, `PlaceOrderButton` manda `buyNow: { productId, quantity }` junto com o endereço.
- **API:** `POST /orders?store=` aceita `buyNow` (`BuyNowDto`: UUID e quantidade de 1 a 99). `OrdersService.createBuyNow` usa o mesmo caminho de `createFromCart` (`placeOrder`), com uma origem diferente: em vez do carrinho trancado e esvaziado, uma linha com o produto da loja. Valem as mesmas regras: preço lido do banco, estoque baixado com a condição `stock >= quantidade`, frete e prazo da loja, endereço obrigatório para entrega, chave de idempotência. Produto de outra loja ou removido responde `UNAVAILABLE`.

## Limites

- O botão está só na página do produto. O cartão do produto e o feed do celular ganham o botão no PBI-86.
- Nada foi rodado localmente (testes, `tsc`, lint) nem visto no navegador; o CI roda tudo. `orders.service.spec.ts` ganhou casos para `createBuyNow` (só o item, carrinho intocado, outra loja, sem estoque, repetição com a mesma chave, endereço).
- Não há migração. Cupom e promoção por unidades são do PBI-82 e ainda não estão na `staging`; quando entrarem, o `createBuyNow` precisa passar por elas como o carrinho passa.
