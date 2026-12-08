# Escolha estratégica de produtos, compra direta e vitrine em tela cheia no celular

**Estado: dividido em 2026-12-08 em quatro PBIs (83 a 86), cada um com uma tarefa e um PR para a `staging`.** Nada aqui foi construído.

| PBI | O que entrega | Depende de |
|---|---|---|
| 83 | Destaques do lojista e mais vendidos na ordem da home da loja | nada |
| 84 | "Para você": visitas, fórmula, mistura, chave em `/account`, medição offline | 83 |
| 85 | Comprar agora, só o item escolhido | nada |
| 86 | Feed em tela cheia no celular | 83 e 85 (usa a ordem e o botão) |

## O que o dono pediu

1. A **página inicial do Orbit é o site de vendas do Orbit** (para o lojista). Nada disto vai nela: tudo acontece **na loja** do lojista e **vale só para aquela loja**.
2. **Destaques do lojista** e **"Para você"** (o que o cliente provavelmente gosta) não são seções nem categorias: são uma **escolha estratégica da ordem dos produtos**. Os dois se **misturam**, sem título e sem separação do resto dos produtos da home.
3. No máximo **10 produtos de cada** origem.
4. Se o lojista não escolher destaques, entram os **mais vendidos**.
5. No **celular**, a vitrine ocupa a **tela toda**, um produto por vez, **como no Instagram**, com rolagem intuitiva e infinita. O objetivo é a pessoa **gastar tempo olhando** os produtos, mesmo sem querer comprar, e querer comprar.
6. **"Comprar agora"** compra **só o item escolhido**; o carrinho continua como está, no carrinho.
7. **Produtos parecidos de outras lojas**: ideia para o futuro, fora deste PBI.

## Cuidado com o nome

No código, "highlights" já é outra coisa: a faixa de benefícios sob o banner (`apps/web/lib/highlights.ts`, `Store.highlights`, `/panel/highlights`). Os produtos escolhidos pelo lojista se chamam **featured** (`featuredPosition`) e os personalizados, **for you**. Na tela, o lojista vê "Produtos em destaque" no painel; o cliente **não vê nome nenhum**, só a ordem.

## A ordem dos produtos na home da loja

Uma lista só. Sem busca, sem categoria e sem ordenação escolhida, a home monta a lista assim:

1. **Escolhidos pelo lojista** (até 10, na ordem dele) e **"Para você"** (até 10) são **intercalados**: um do lojista, um "Para você", um do lojista... Quando uma origem acaba, a outra segue sozinha.
2. **O resto dos produtos** vem logo depois, na ordem normal, **sem título e sem divisória**. O cliente não percebe onde terminam os escolhidos.
3. Um produto **nunca aparece duas vezes**.

Com busca, categoria ou ordem escolhida pelo cliente, a lista é a normal: quem procurou algo recebe o que procurou.

O lojista, em Configurações, controla cada origem à parte: **liga ou desliga** e define **quantos produtos** (0 a 10). Os dois ligados é o padrão.

| Origem | De onde vem | Quando falta |
|---|---|---|
| **Escolhidos do lojista** | A lista que ele monta e ordena no painel. | Sem nenhum escolhido: os **mais vendidos** dos últimos 30 dias ocupam as vagas. Sem vendas ainda: não ocupam nada. |
| **Para você** | O que o cliente curtiu, comprou ou olhou **naquela loja**. | Cliente anônimo, novo, com a personalização desligada ou com a origem desligada pelo lojista: as vagas ficam com a outra origem. |

### De onde vem "o que o cliente gosta"

Sinais, do mais forte ao mais fraco (pesos de partida, a medir):

1. **Compra** (pedido pago): 5.
2. **Carrinho**: 3.
3. **Favorito** (já existe, `Favorite`): 3.
4. **Visita ao produto** (novo, `ProductView`): 1. No feed do celular conta como visita o produto que ficou à vista por cerca de 1 segundo, não todo o que passou rolando.

Cada sinal vale pela **categoria** e pela **faixa de preço** do produto e perde força com o tempo (meia-vida de 30 dias). A nota de um candidato é a afinidade da categoria, um pouco de proximidade de preço e um pouco de popularidade na loja. Ficam fora: o que o cliente já comprou, o que está no carrinho, o que está inativo ou sem estoque.

**A primeira versão não usa aprendizado de máquina**: é uma fórmula simples e explicável, em TypeScript, atrás de uma porta (`RecommendationEngine`), para um modelo do scikit-learn entrar depois sem mudar a tela. Regra do projeto: um modelo só entra se ganhar da fórmula e da linha de base "mais vendidos", com divisão no tempo, e o resultado é reportado com honestidade, inclusive se não ganhar.

**Medição honesta.** Dá para comparar a fórmula com "mais vendidos" **offline**, nos dados simulados: esconder a última compra de cada cliente e contar quantas vezes ela aparece entre as N recomendadas. Isso mede só dados simulados e **não prova nada sobre clientes reais**; o README não pode citar um número sem essa ressalva.

## Vitrine em tela cheia no celular

Só dentro de cada loja (o Orbit não tem uma lista de produtos de todas as lojas). Em tela estreita, a lista de produtos da home vira um **feed vertical**, na mesma ordem acima:

- **Um produto por tela**, a foto grande ocupando quase toda a altura (`100dvh`), com a rolagem que **encaixa de produto em produto** (`scroll-snap`). Deslizar para cima passa para o próximo; não há botão de "próxima página".
- Sobre a foto: nome, preço (com o preço promocional, quando houver), o coração de favorito e dois botões, **Comprar agora** e **Adicionar ao carrinho**. Tocar na foto abre a página do produto. Passar para o lado troca as fotos da galeria do produto.
- Um aviso discreto "deslize para ver mais" aparece na primeira vez, e some depois que a pessoa rola.
- **Rolagem infinita**: as próximas páginas (`PAGE_SIZE`) são carregadas antes de a pessoa chegar ao fim, e as fotos dos próximos produtos são pré-carregadas, para não aparecer tela em branco. A lista só termina quando os produtos acabam.
- O topo da loja (capa, categorias e busca) fica acima do primeiro produto; a barra do cabeçalho com o carrinho continua visível.
- No computador, a home continua sendo a grade com os números de página.
- Acessibilidade: quem usa leitor de tela ou teclado, tem "reduzir movimento" ligado ou está sem JavaScript recebe a lista normal com botão "Ver mais".

**O que vale e o que não está provado.** O desenho favorece olhar sem pressa, mas a frase "isso faz o cliente comprar mais" é uma **hipótese**: só pode aparecer em texto para o lojista depois de medida (por exemplo, pedidos de quem usou o feed contra quem usou a grade). Nenhuma técnica que force a pessoa a ficar (travar a saída, esconder o fim da lista) entra.

**Riscos que a tarefa confere antes de prometer.**
- As imagens ficam no banco e saem pelo `/api/images/[id]` no tamanho original: foto grande em tela cheia no celular pode pesar. Se pesar, a tarefa gera uma versão reduzida por imagem, ou o PR diz que não foi feito.
- A tela busca as páginas seguintes pelo proxy `/api/bff` do web (as páginas não falam com o BFF pelo navegador).
- Ao voltar da página de um produto, o feed pode recomeçar do topo; a tarefa guarda a posição no `sessionStorage`, e o PR diz se funcionou.
- Os critérios do feed só valem depois de **ver no celular de verdade** (ou na emulação do navegador); o teste automático não prova que a rolagem é agradável.

## Comprar agora

Um botão **"Comprar agora"** na página do produto, no cartão e no feed do celular. Ele leva ao checkout **só com aquele item** (a quantidade escolhida). **O carrinho não é tocado**: o que já estava nele continua lá, e o item comprado agora não entra nele. Quem não entrou vai ao login da loja e volta ao checkout.

- É um caminho de pedido à parte do carrinho: o pedido nasce da lista de itens que o checkout recebeu (`buyNow`), não do carrinho do cliente.
- As regras do carrinho valem do mesmo jeito: estoque, promoção por unidades, cupom, frete e retirada.
- Se o pagamento falha ou a pessoa desiste, o carrinho continua exatamente como estava.

## Produtos parecidos em outras lojas (fora deste PBI)

A fórmula é da loja e **só usa dados da loja**. Mostrar produtos de outra loja a quem está numa loja é uma decisão de produto à parte: o Orbit não lista lojas, e o cliente de uma loja passaria a ver a concorrente. Fica anotado como ideia, sem PBI.

## Privacidade

- O histórico é de cada loja: o lojista **não vê** o que o cliente olhou em outra loja, e a loja A não usa sinais da loja B.
- A pessoa liga ou desliga em `/account` ("Personalizar o que eu vejo"). Desligado, ela vê só a escolha do lojista e o histórico de visitas dela é apagado.
- `ProductView` entra na tabela de retenção (`privacidade-e-retencao.md`) com 90 dias e some junto com a conta.
- A Política de Privacidade passa a dizer que visitas, favoritos e compras personalizam a vitrine (continua sendo um modelo a revisar com um advogado).
- Conteúdo de produto é dado, nunca instrução: o texto da descrição não entra na nota.

## Decisões que tomei (o dono pode trocar)

- **Um PBI só**; o lojista escolher a ordem vem primeiro porque não depende de histórico.
- **Fórmula antes de modelo**: um modelo precisa de dados reais que o Orbit ainda não tem.
- **Só clientes com conta** têm "Para você". Visitante anônimo recebe a escolha do lojista e os mais vendidos.
- **Sem etiqueta** nos produtos escolhidos ou "Para você": a mistura é invisível, como o dono pediu.
- Personalização **ligada por padrão** (a pessoa desliga em `/account`), porque usa só dados da própria loja.
- O assistente do painel **não** ganha ferramenta de destaques agora.

## Pergunta para o dono

- No feed do celular, o cliente vê o **preço e os dois botões sobre a foto** (como descrito) ou prefere a foto limpa e os botões numa barra embaixo? É só um desenho; posso começar pelo descrito.

## Ao terminar o PBI

- Escrever `docs/pbi/PBI-80.md` e atualizar o `docs/project-state.md`.
- Uma entrada no changelog do lojista e a atualização da página de regras de negócio (regra do PBI-77).
- Migrações novas (`Product.featuredPosition`, a configuração das origens na loja, `ProductView`, a preferência da conta): o dono as aplica e roda `prisma generate` no contêiner da API.
