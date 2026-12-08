# PBI-83: Produtos em destaque na página inicial da loja

Branch: `pbi/83-featured-products` → `staging` (um PR só). Plano e decisões: [`ideas/produtos-em-destaque.md`](../ideas/produtos-em-destaque.md).

## O que entrega

O lojista escolhe até 10 produtos que vêm **primeiro** na lista de produtos da página inicial da loja. Para o cliente não há seção, título nem etiqueta: é só a ordem da lista, e o resto dos produtos vem logo depois, sem separação.

## Como funciona

- **Painel:** `/panel/featured` (menu "Produtos em destaque"). O lojista liga ou desliga, escolhe quantos mostrar (0 a 10), adiciona produtos e os ordena com as setas. Salvar chama `PUT /products/featured` (a lista ordenada; só produtos ativos da própria loja) e `PATCH /stores/mine` (`featuredEnabled`, `featuredCount`).
- **Dados:** `Product.featuredPosition` (1 é o primeiro; nulo quando não é destaque), `Store.featuredEnabled` (padrão ligado) e `Store.featuredCount` (padrão 10). Migração `20261208120000_add_featured_products`.
- **Ordem da página inicial:** o web pede `GET /products?store=<slug>&featuredFirst=true`. A API (`ProductsService.list`) põe na frente os escolhidos, na ordem do lojista (só ativos e com estoque, até `featuredCount`), e depois o resto na ordem normal, sem repetir. Se o lojista não escolheu nenhum, entram os **mais vendidos dos últimos 30 dias** (unidades em pedidos pagos, enviados ou entregues). Sem vendas, a lista é a normal. O `total` e a paginação não mudam.
- **Quando não vale:** com busca, categoria, "só com estoque" ou uma ordem escolhida pelo cliente (diferente de nome), o pedido vem sem `featuredFirst` ou a API o ignora, e a lista é a normal.

## Limites

- O seletor do painel lista até 100 produtos (busca pelo nome dentro deles).
- "Mais vendidos" conta unidades pagas da própria loja nos últimos 30 dias; não há cache, é uma consulta por abertura da página inicial.
- A mistura com o "Para você" é o PBI-84; o botão "Comprar agora" é o PBI-85 e o feed do celular é o PBI-86.
- Não há entrada no changelog do lojista nem na página de regras de negócio porque o PBI-77 ainda não está na `staging`; quando estiver, esta entrada precisa ser acrescentada.
- Nada foi rodado localmente (testes, `tsc`, lint) nem visto num navegador: o CI roda tudo. O dono precisa aplicar a migração e rodar `prisma generate` no contêiner da API.
