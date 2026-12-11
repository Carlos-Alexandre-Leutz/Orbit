# PBI-40: Modo demo

Pull request: `pbi/40-demo-mode` → `staging`. Detalhes e limites em [`modo-demo.md`](../modo-demo.md).

## O que foi entregue

- **O botão "Try without signing up"** na página inicial, que cria a demo e leva ao painel, e um aviso de demo no painel.
- **O vendedor de demonstração com dados fictícios:** uma conta de vendedor anônima de 24 horas com a Demo Shop (3 categorias, 8 produtos e cerca de 50 pedidos inventados), em `POST /demo/start`.
- **Limites de uso e orçamento diário do modelo:** demos vivas (200), demos por minuto (20), 15 perguntas por hora por demo e um orçamento diário de modelo (US$ 2 por padrão). **Não há limite por endereço:** cada navegador tem uma demo só, e quem clica de novo volta para a loja que já tem.
- **Volta para a demo e tela de progresso:** quem já tem uma demo viva volta para ela (pelo cookie); quem é novo vê uma tela cheia com mensagens animadas enquanto a loja é criada e cai na página principal da loja (`/<slug>`).
- **Imagens da demo:** logo, banner e uma foto por produto, desenhadas em PNG pelo código (`demo-images.ts`), sem arquivos nem dependência nova.
- **Barra do dono na vitrine:** quem olha a própria loja vê "Back to your panel", "Store settings" e "Products" no topo.
- **Expirar e apagar usuários anônimos:** um job por hora apaga as demos vencidas (pedidos, loja e conta) e os visitantes anônimos sem pedido.

## Testes rodados localmente

API: 44 testes dos pacotes `demo` e `agents` (os dados, a criação da conta e da loja, os limites, o orçamento, a limpeza e o limite de perguntas da demo no chat do vendedor); `tsc` e `eslint` limpos. Web: 91 testes (vitest), `next build`; BFF: `tsc`.

## Limites

O endereço por demo vale no servidor do site e confia em `X-Forwarded-For`; o orçamento conta todo o gasto de modelo do dia; nada foi visto num navegador nem rodou contra um PostgreSQL de verdade.
