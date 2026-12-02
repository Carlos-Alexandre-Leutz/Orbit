# Modo demo

**Última atualização: 2026-12-01 (PBI-40).** O botão **"Try without signing up"** da página inicial dá a quem chega uma conta de vendedor temporária, com uma loja de produtos e pedidos **inventados**, para usar o painel e o assistente na hora. Tudo some quando a demo acaba. Nada disto foi visto num navegador nem rodou contra um banco de verdade.

## O que a pessoa recebe

- Uma conta de vendedor **anônima** (`isAnonymous`, papel `SELLER`) que vale **24 horas** (`DEMO_TTL_HOURS`), sem senha utilizável.
- Uma loja publicada, a **Demo Shop**, com 3 categorias, 8 produtos e cerca de **50 pedidos fictícios nos últimos 75 dias** (mais nos fins de semana, um pouco mais recentes que antigos, e os mais novos ainda por enviar), gerados por uma fórmula fixa (`demo/demo-data.ts`): tem o que mostrar num gráfico de vendas, numa previsão e numa conferência de reposição. Nenhuma pessoa, loja ou venda é real.
- Um aviso no painel dizendo que é uma demo, que será apagada e com o caminho para criar uma loja de verdade.

## Os limites

| Limite | Valor padrão | Onde |
|---|---|---|
| Demos vivas ao mesmo tempo | 200 (`DEMO_MAX_ACTIVE`) | API: recusa com 503 "The demo is full" |
| Demos iniciadas por minuto, todos juntos | 20 (`DEMO_PER_MINUTE`) | API: recusa com 429 |
| Perguntas ao assistente por demo | 15 por hora (`DEMO_CHAT_PER_HOUR`) | API |
| **Orçamento diário do modelo** | US$ 2 (`DEMO_DAILY_BUDGET_MICRO_USD`) | API: quando o custo de modelo do dia (UTC) chega nele, uma demo não pergunta mais até o dia seguinte |

O orçamento conta **todo o gasto de modelo do dia**, não só o das demos (a tabela `LlmCall` não liga uma chamada a quem a fez), então ele é conservador: um dia de uso pesado de vendedores de verdade também fecha o assistente das demos. Um vendedor de verdade nunca é barrado por ele.

## A expiração e a limpeza

Uma vez por hora (`DEMO_CLEANUP_HOURS`, `0` desliga) um job apaga as demos vencidas: **os pedidos, a loja (com os produtos e as categorias que vão com ela) e a conta**, nessa ordem, porque um produto com pedido não pode ser apagado. Cada demo é apagada numa transação; uma que falha é registrada e não para as outras. O mesmo job apaga os visitantes anônimos comuns sem pedido. Os pedidos de uma demo são fictícios, então ao contrário dos de um cliente de verdade não são guardados.

## Limites desta entrega

- **Não há limite por endereço.** Cada navegador tem uma demo só: quem clica de novo no botão volta para a loja que já tem (pelo cookie da sessão), sem criar outra. Quem apaga os cookies ganha uma loja nova; o que segura o abuso são os limites globais da API (demos vivas e por minuto).
- A demo foi vista num navegador só no desenvolvimento local (2026-12-02): o botão, a tela de progresso, a loja com imagens, o painel e uma pergunta ao assistente com o Gemini real. Não foi vista no QA, e o job de limpeza nunca rodou contra um PostgreSQL de verdade.
- Imagens da demo: logo, banner e fotos dos produtos são PNGs desenhados pelo código (gradientes e círculos), não fotos de verdade.
- O orçamento é global e em dólares de modelo; sem a chave do Gemini nada é gasto, então ele nunca foi exercitado.
- O cookie vale a duração da demo: quem fecha a aba volta à mesma loja pelo botão, mas quem apaga os cookies ou troca de navegador a perde.
