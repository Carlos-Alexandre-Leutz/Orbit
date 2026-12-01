# PBI-76: Assistente do vendedor no painel

Pull request: `feat/seller-chat` → `staging`. Decisão em [ADR-016](../adr/ADR-016-seller-assistant.md).

## Por que

O dono quer que o vendedor opere a loja pelo chat: buscar tudo da loja e responder, e fazer à mão, pela conversa, o que for possível no painel. Isso cobre o que o backlog chamava de "Seller agent" (PBI-32).

## O que foi entregue

- **API:** `POST /seller/chat` (só `SELLER`), o agente `seller_agent` e 14 ferramentas `seller.*`: 6 de leitura (visão geral, categorias, produtos, pedidos, vendas, estoque) e 8 de escrita (criar categoria, criar, alterar e esconder produto, alterar a loja, enviar, entregar e cancelar pedido).
- **Aprovação:** toda escrita fica pendente até o vendedor aprovar; o chat mostra um cartão com Aprovar e Rejeitar ([ADR-013](../adr/ADR-013-human-approval.md)).
- **Política v3:** o papel `SELLER` ganha só as ferramentas `seller.*`; o visitante continua com as `store.*`.
- **BFF:** `POST /seller/chat`. **Web:** botão no canto do painel (`SellerChat`), que abre a conversa e atualiza a página depois de uma aprovação.

## Testes rodados localmente

API: ferramentas, serviço do chat e política (112 testes dos pacotes `tools`, `policy` e `agents` passaram, mais 3 do serviço do vendedor); BFF 33; web 87 (vitest) e `tsc`/`eslint` dos arquivos novos. O build do web e as suítes que dependem do cliente Prisma novo e do `mongodb` não rodam nesta máquina; o CI as roda.

## Limites

- O Gemini real nunca rodou: sem `GEMINI_API_KEY` na API o assistente responde que não está disponível.
- A tela não foi vista num navegador, nem no celular.
- Não há imagens, chaves de pagamento, cobrança nem dados de clientes pelo chat, de propósito.
- Operações em lote geram um cartão por mudança.
- O texto das aprovações vem do que o agente propôs; o vendedor precisa ler o cartão antes de aprovar.
