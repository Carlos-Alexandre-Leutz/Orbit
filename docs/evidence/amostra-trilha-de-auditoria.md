# Amostra de uma trilha de auditoria

**Isto é um exemplo escrito à mão, com dados inventados, para mostrar como a trilha de um pedido se lê.** Não foi gerado por uma execução real do sistema, e os ids e horários não existem em banco nenhum. As colunas são as do export real (`GET /<ADMIN_PATH>/audit/export?format=csv`, [`audit-export.ts`](../../apps/api-tasks/src/audit/audit-export.ts)); quando o sistema tiver uso de verdade, esta amostra deve ser trocada por uma trilha real, sem dados pessoais.

## Cenário

A vendedora pediu ao assistente do painel que enviasse o pedido `6f1c2d90-...`. O assistente propôs, ela aprovou, o pedido foi enviado. Depois um administrador baixou a trilha do pedido.

## A trilha do pedido (consulta por `orderId`, mais antigo primeiro)

| Quando (UTC) | Ferramenta | Resultado | Quem agiu | Aprovado por | Agente | Detalhes |
|---|---|---|---|---|---|---|
| 2026-12-01 14:02:11 | `seller.list_orders` | SUCCESS | SELLER 2a9f31c4 | — | seller_agent | `{"status":null}` |
| 2026-12-01 14:02:19 | `seller.ship_order` | PENDING_APPROVAL | SELLER 2a9f31c4 | — | seller_agent | `{"orderId":"6f1c2d90-..."}` |
| 2026-12-01 14:02:41 | `approvals.approve` | SUCCESS | SELLER 2a9f31c4 | 2a9f31c4 | — | `{"tool":"seller.ship_order"}` |
| 2026-12-01 14:02:41 | `seller.ship_order` | SUCCESS | SELLER 2a9f31c4 | 2a9f31c4 | seller_agent | `{"orderId":"6f1c2d90-..."}` → `{"id":"6f1c2d90-...","status":"SHIPPED"}` |
| 2026-12-01 14:20:03 | `admin.audit_export` | SUCCESS | ADMIN 71be0a55 | — | — | `{"format":"csv","orderId":"6f1c2d90-..."}` → `{"rows":4,"truncated":false}` |

## Como ler

- A decisão do agente (`PENDING_APPROVAL`), a aprovação e a execução são três linhas separadas: quem propôs, quem decidiu e o que rodou.
- A última linha é a própria exportação: tirar evidência do sistema também fica registrado.
- Nada de e-mail, telefone ou endereço aparece: o redator de dados pessoais (PBI-15) os tira antes de gravar.
