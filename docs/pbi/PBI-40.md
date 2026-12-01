# PBI-40: Modo demo

Pull request: `pbi/40-demo-mode` → `staging`. Detalhes e limites em [`modo-demo.md`](../modo-demo.md).

## O que foi entregue

- **O botão "Try without signing up"** na página inicial, que cria a demo e leva ao painel, e um aviso de demo no painel.
- **O vendedor de demonstração com dados fictícios:** uma conta de vendedor anônima de 24 horas com a Demo Shop (3 categorias, 8 produtos e cerca de 50 pedidos inventados), em `POST /demo/start`.
- **Limites por visitante e por IP e orçamento diário do modelo:** demos vivas, demos por minuto, 3 demos por hora por endereço, 15 perguntas por hora por demo e um orçamento diário de modelo (US$ 2 por padrão).
- **Expirar e apagar usuários anônimos:** um job por hora apaga as demos vencidas (pedidos, loja e conta) e os visitantes anônimos sem pedido.

## Testes rodados localmente

API: 44 testes dos pacotes `demo` e `agents` (os dados, a criação da conta e da loja, os limites, o orçamento, a limpeza e o limite de perguntas da demo no chat do vendedor); `tsc` e `eslint` limpos. Web: 91 testes (vitest), `next build`; BFF: `tsc`.

## Limites

O endereço por demo vale no servidor do site e confia em `X-Forwarded-For`; o orçamento conta todo o gasto de modelo do dia; nada foi visto num navegador nem rodou contra um PostgreSQL de verdade.
