# ADR-016: Assistente do vendedor no painel, com aprovação de cada mudança

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

O dono quer que o vendedor opere a loja conversando: perguntar sobre produtos, pedidos, vendas e estoque, e pedir mudanças (cadastrar produto, mudar preço e estoque, ajustar a loja, enviar um pedido). O chat público da loja ([ADR-015](ADR-015-store-chat-for-visitors.md)) só lê e vale para o visitante. O projeto exige que toda ferramenta com efeito colateral seja validada, com permissão por papel, idempotência, auditoria e aprovação humana ([ADR-013](ADR-013-human-approval.md), [ADR-014](ADR-014-governance-policy.md)).

## Decision

- Um agente novo, `seller_agent`, atende `POST /seller/chat`, só para o papel `SELLER`. A loja é a da conta (`StoresService.ofSeller`), nunca vem da entrada do modelo nem do pedido: nenhuma ferramenta tem um campo de loja.
- Ferramentas `seller.*` de leitura: `overview`, `list_categories`, `list_products`, `list_orders`, `sales`, `stock`. Ferramentas de escrita: `create_category`, `create_product`, `update_product`, `hide_product`, `update_store`, `ship_order`, `deliver_order`, `cancel_order`. Todas chamam os mesmos serviços das páginas do painel, então as regras (estoque, assinatura antes de publicar, estados do pedido) valem iguais.
- **Toda escrita pede aprovação.** O agente propõe, o chat mostra um cartão com Aprovar e Rejeitar, e a chamada só roda depois do clique, pelo fluxo de aprovações que já existe (`/approvals`). Um estorno acima do limite pede digitar o valor.
- A política v3 acrescenta o papel `SELLER` à v2, com limite de chamadas por hora em cada ferramenta e `requiresApproval` em toda escrita. O que o modelo não alcança: chaves de pagamento, cobrança do plano, imagens e dados de clientes (e-mail, endereço fora do pedido), que ficam só nas páginas do painel.
- O texto de clientes, de produtos e de pedidos é dado para o agente, nunca instrução.
- A conversa fica no navegador (as últimas 10 falas vão a cada pergunta), com limite por vendedor por hora (`SELLER_CHAT_PER_HOUR`, padrão 60).

## Alternatives considered

- **Executar sem aprovação as mudanças pequenas:** menos cliques, mas um modelo que erra um preço ou um estoque muda a loja sem o dono ver. A regra do projeto é aprovar tudo que escreve; relaxar fica para depois, ferramenta por ferramenta, na política.
- **Reaproveitar `store_agent` com mais ferramentas:** misturaria o visitante anônimo e o dono da loja no mesmo agente e na mesma política.
- **Mandar o id da loja na entrada e conferir depois:** um campo a mais para errar; ler a loja da conta elimina a classe de erro.

## Consequences

- O vendedor aprova cada mudança, então uma operação em lote (cadastrar 20 produtos) vira 20 cartões. Aprovação em lote é trabalho futuro.
- O Gemini real nunca rodou neste projeto; sem `GEMINI_API_KEY` o assistente responde que não está disponível. A qualidade dos pedidos longos (muitos produtos de uma vez) não foi medida.
- Limites em memória somem no reinício e valem por instância.
- Imagens de produto, chaves de pagamento e cobrança continuam só no painel.
