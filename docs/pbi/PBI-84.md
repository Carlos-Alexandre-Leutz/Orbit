# PBI-84: "Para você" na página inicial de cada loja

Branch: `pbi/84-picks-for-you` → `staging` (um PR só). **Parte do PBI-83** (a branch sai dela): o PR do PBI-83 precisa ser mergeado antes. Plano: [`ideas/produtos-em-destaque.md`](../ideas/produtos-em-destaque.md).

## O que entrega

Para o cliente que entrou, a página inicial da loja põe no começo da lista, **misturados um a um** com os produtos escolhidos pelo lojista (PBI-83), produtos parecidos com o que ele comprou, colocou no carrinho e olhou **naquela loja**. Sem título, sem etiqueta. Quem não entrou, quem desligou a opção e quem ainda não fez nada na loja vê só a escolha do lojista.

## Como funciona

- **Sinais** (`catalog/recommendations.ts`): compra (peso 5), carrinho (3) e visita a produto (1), cada um votando na categoria do produto e perdendo metade do peso a cada 30 dias. A nota de um produto é a afinidade da categoria, com um acréscimo de até 25% se o preço está perto do que a pessoa costuma olhar. Fora da lista: o que já foi comprado, o que está no carrinho, produtos inativos ou sem estoque, e categorias sem nenhum sinal. Desempate: preço mais próximo, depois o mais novo.
- **Porta:** `RecommendationEngine`; a fórmula é `RulesRecommendationEngine` (sem aprendizado de máquina). Um modelo pode entrar no lugar sem mudar o serviço.
- **Dados:** `ProductView` (quem abriu qual produto, em qual loja, quando), `User.personalize` (padrão ligado), `Store.forYouEnabled` e `Store.forYouCount` (padrão ligado, 10). Migração `20261208130000_add_picks_for_you`.
- **Visitas:** a página do produto (`/<loja>/products/<id>`) chama `POST /products/:id/view` quando há sessão. A mesma visita só é registrada de novo depois de 30 minutos, e nada é guardado para quem desligou a opção. Visitas somem em 90 dias (`RETENTION_PRODUCT_VIEW_DAYS`, tabela em `privacy/retention-policy.ts`) e com a conta (`onDelete: Cascade`).
- **Lista da página inicial:** `GET /products?featuredFirst=true` agora aceita a sessão (o BFF repassa o `Authorization`; a API só lê o `sub` do token, e um token ruim vale como "ninguém"). `ProductsService.list` mistura (`mixPicks`) as escolhas do lojista com as do cliente, sem repetir; vale só sem busca, categoria, filtro ou ordem escolhida, como no PBI-83.
- **Lojista:** na página `/panel/featured`, liga ou desliga "misturar produtos escolhidos para cada cliente" e escolhe quantos (0 a 10).
- **Cliente:** em `/account`, "Personalizar o que eu vejo" (`GET`/`PATCH /account/preferences`). Desligar apaga as visitas guardadas; compras ficam, porque são pedidos. A Política de Privacidade (`privacy.s2.p7`) passou a citar a navegação em uma loja e os 90 dias.

## Limites e o que não foi feito

- **Favoritos não entram nos sinais**: o modelo `Favorite` está no PBI-82, que ainda não está na `staging`. Quando entrar, é uma consulta a mais em `picksForShopper` e um peso (3 na tabela do plano).
- **Popularidade na nota** ficou de fora; o desempate é por preço e data.
- **Só cliente com conta** é personalizado; o anônimo não, para não precisar de um cookie de visitas.
- O seletor de visitas conta a abertura da página do produto no servidor, não o tempo na tela.
- **Comparação offline** (`recommendations.spec.ts`): compara a taxa de acerto da fórmula com "mais vendidos" em 300 clientes inventados, escondendo a última compra de cada um. Os dados foram construídos para ter um padrão a achar, então isso confere a mecânica e **não prova nada sobre clientes reais**. O teste imprime os dois números e não os afirma; **ainda não vi o resultado**, porque nada foi rodado localmente. Nenhum número vai para o README.
- Não há entrada no changelog do lojista nem na página de regras de negócio (PBI-77 não está na `staging`).
- Nada foi rodado localmente (testes, `tsc`, lint), nem visto no navegador: o CI roda tudo. O dono aplica a migração e roda `prisma generate` no contêiner da API.
