# PBI-86: Vitrine em tela cheia no celular

Branch: `pbi/86-phone-feed` → `staging` (um PR só). A branch sai da do PBI-85 (que sai da 84 e da 83): os PRs anteriores precisam ser mergeados antes. Plano: [`ideas/produtos-em-destaque.md`](../ideas/produtos-em-destaque.md).

## O que entrega

No celular, a primeira página da lista de produtos da loja vira um **feed em tela cheia**, um produto por tela, no estilo do Instagram, na mesma ordem da página inicial (escolhas do lojista e "Para você" misturadas, depois o resto). No computador continua a grade com os números de página.

## Como funciona

- **`PhoneFeed`** (`components/PhoneFeed.tsx`): contêiner de `100dvh` com `scroll-snap` vertical; cada produto ocupa uma tela, com a foto inteira (`object-contain` sobre preto), o nome, o preço e dois botões, **Comprar agora** (vai a `/<loja>/checkout?buyNow=…`, PBI-85) e **Adicionar ao carrinho** (sem sessão, leva ao login). Tocar na foto abre a página do produto; deslizar para o lado troca as fotos da galeria.
- **Rolagem infinita:** três produtos antes do fim, a página seguinte é pedida (`/api/bff/products?...&page=n`, com a mesma ordem da página inicial e a sessão do cliente) e os produtos novos entram sem repetir (`lib/feed.ts`). Um botão "Ver mais" fica no fim como reserva, e "Por enquanto é só isso" aparece quando acabam.
- **Dica de primeira vez:** "Deslize para cima para ver mais" some na primeira rolagem e não volta (`localStorage`, com fallback se não houver armazenamento).
- **Visitas:** um produto que fica à vista cerca de 1 segundo registra a visita do cliente que entrou (a mesma rota do PBI-84).
- **Quando não é feed:** computador (`md` para cima), "reduzir movimento" ligado, e qualquer busca, filtro, ordem escolhida ou página que não seja a primeira. Nesses casos vale a grade de sempre.
- O cartão do produto da grade passou a ter **Comprar agora** (checkout direto, quantidade 1) e as fotos carregam sob demanda (`loading="lazy"`).

## Limites e o que não foi verificado

- **Não vi o feed num celular nem na emulação do navegador.** A tarefa previa essa conferência e ela **não foi feita**: não subi a stack (só o dono liga o Docker). O que está escrito aqui é o que o código deve fazer, não o que foi visto.
- Não medi o peso das fotos em tela cheia: elas saem do banco no tamanho original (`/api/images/<id>`), então em rede móvel lenta podem pesar. Se pesar, o passo seguinte é gerar uma versão reduzida por imagem.
- Ao voltar da página de um produto, o feed recomeça do topo (a posição não é guardada).
- Sem JavaScript o feed mostra só a primeira página, sem o "Ver mais".
- O coração de favorito não está no feed, porque os favoritos são do PBI-82 e ainda não estão na `staging`.
- "O feed faz o cliente comprar mais" é uma hipótese, não medida; não entra em nenhum texto para o lojista.
- Nada foi rodado localmente (testes, `tsc`, lint). `lib/feed.test.ts` cobre as funções puras do feed; o CI roda tudo.
