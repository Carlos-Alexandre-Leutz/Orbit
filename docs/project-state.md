# Estado do projeto

Onde o projeto está e o que vem a seguir. Uma sessão de IA lê isto primeiro e atualiza ao fim de cada PBI e de cada sessão (ver [`working-agreement.md`](working-agreement.md)). As perguntas para o dono estão em [`open-questions.md`](open-questions.md). **Última atualização: 2026-12-08.**

## Onde estamos

**2026-11-25: o chat virou o assistente de cada loja** (branch `feat/store-chat`, ainda sem PR): botão no canto inferior direito da loja, chat público e só de leitura, política v2, variáveis `STORE_CHAT_PER_VISITOR_HOUR` e `STORE_CHAT_PER_STORE_HOUR`. Falta `GEMINI_API_KEY` no QA e ver a tela num navegador. Ficaram sem uso na interface: `/conversations` (BFF e API), as ferramentas de carrinho e pedido, a política v1 e o roteador de intenção.

A `staging` tem os PBI-01 a PBI-09, PBI-55, PBI-59, PBI-60, PBI-61, PBI-62, PBI-63, PBI-64 e PBI-65 a PBI-70, PBI-72 e PBI-73, todos com os checks verdes. Cada PBI tem um documento com as evidências e os limites: [`pbi/`](pbi).

| PBI | O que entregou |
|---|---|
| 01 a 04 | Fluxo no GitHub, base do template SaaS, documentação inicial, ambiente local |
| 05 | CI: checks de TypeScript, Python e Docker, um deploy inerte da staging, um script de tempos do pipeline |
| 06 | Papéis (cliente, vendedor, admin), sessões assinadas, guardas por papel, contas temporárias de visitante |
| 07 | Catálogo de produtos: API, busca, carga de dados de exemplo, testes de integração no PostgreSQL |
| 55 | Sessão do web (cookie httpOnly, [ADR-003](adr/ADR-003-web-session-cookie.md)), menu por papel, banner, páginas do catálogo, páginas do vendedor |
| 08 | Carrinho: modelo, regras com trava de linha, página do carrinho. A tarefa do Redis foi cortada. |
| 09 | Pedidos e pagamento de teste: máquina de estados, porta de pagamento com um falso e um adaptador do Stripe (nunca executado contra o Stripe), webhook, idempotência, cancelamento com estorno, e-mail de confirmação, páginas de checkout e de pedido. |
| 59 | Lojas e propriedade: modelo de loja e regras do link, cadastro de vendedor que cria a loja, produtos, carrinhos e pedidos por loja (dados existentes numa loja de demonstração), testes de isolamento ([ADR-005](adr/ADR-005-stores-and-storefronts.md), aceito). |
| 60 | Vitrine no link da loja: página `/<slug>` com busca, páginas de produto, carrinho, checkout e pedidos sob o link, a lista de lojas na página inicial, menu por papel e por loja. |
| 62 | Fluxo de trabalho e scripts do dia a dia (`scripts/dev test` e `scripts/dev pr`), documentados em [`fluxo-de-trabalho.md`](fluxo-de-trabalho.md). |
| 63 | E-mail do QA: porta `MailTransport` com adaptadores SMTP e HTTP (a API de e-mail do dono), falha de envio responde 503, páginas de senha pelas rotas `/api/session/*`. |
| 64 | Deploy automático do QA: o job `redeploy` do `publish-images.yml` chama os deploy hooks do Render. |
| 65 | Cadastros: o lojista se cadastra em `/sell`; o cliente se cadastra e entra dentro da loja (`/<slug>/register`, `/<slug>/login`); uma conta do Orbit vale para tudo (quem tem loja também compra, e quem comprou pode abrir loja). |
| 70 | Conta global do cliente: `/account` com os pedidos de todas as lojas, ligação cliente × loja, consentimento de marketing por loja, apagar a conta. |
| 61 | Painel do lojista em `/panel`: início com resumo e checklist, produtos, pedidos (enviar e entregar), clientes, configurações da loja. |
| 66 | Aparência da loja: logo, capa, cor, slogan e contato, aplicados à vitrine e ao login da loja. |
| 67 | Imagens (no banco, atrás da porta `ImageStorage`), galeria do produto, avisos de estoque baixo e esgotado. |
| 68 | Vitrine com capa, categorias e cartões com foto; página do produto e carrinho redesenhados; página inicial da plataforma. |
| 69 | Tela de pagamento simulado com cartão aprovado e recusado ([`pagamento-simulado.md`](pagamento-simulado.md)). |
| 72 | Plataforma de lojas pronta para o QA: conta única, onboarding, pagamento por loja (Stripe e Mercado Pago), área do dono, mensalidade do lojista, entrega (endereço, previsão, rastreio, nota fiscal), termos e privacidade ([`pbi/PBI-72.md`](pbi/PBI-72.md)). |
| 73 | Mensalidade do lojista com formulário de cartão dentro do Orbit (sem conta no Mercado Pago), e-mail cobrado escolhido pelo lojista, alerta de teste grátis ao publicar sem plano ([`pbi/PBI-73.md`](pbi/PBI-73.md)). Falta `ORBIT_BILLING_MP_PUBLIC_KEY` na API do QA. |
| 74 | Mensagens de erro amigáveis e alertas: um formato único de erro na API (`statusCode`, `code`, `message`), o texto cru do Mercado Pago trocado por mensagens que a pessoa entende e um diálogo de alerta nos formulários ([`pbi/PBI-74.md`](pbi/PBI-74.md)). |
| 76 | Assistente do vendedor no painel: lê a loja inteira (produtos, pedidos, vendas, estoque) e propõe mudanças (produtos, categorias, configurações, envio e cancelamento de pedidos) que só valem depois que o vendedor aprova no chat ([`pbi/PBI-76.md`](pbi/PBI-76.md), [ADR-016](adr/ADR-016-seller-assistant.md)). Precisa de `GEMINI_API_KEY` na API. |
| 78 | Logs do admin: página que lista as chamadas ao modelo com o erro de cada falha e a contagem de erros das últimas 24h ([`pbi/PBI-78.md`](pbi/PBI-78.md)). |
| 79 | Inglês e português do Brasil na tela, e tema claro e escuro, escolhidos no cabeçalho e guardados em cookies ([`pbi/PBI-79.md`](pbi/PBI-79.md)). Toda a tela do web está nos dois idiomas e a conta guarda o idioma (`User.language`), então a validação da API e os e-mails também saem no idioma da pessoa (as 6 tarefas estão feitas). A migração `20261204120000_add_user_language` ainda não foi aplicada no banco do dono; depois dela, `prisma generate` no contêiner da API. |
| 81 | Endurecimento da vitrine: produtos de loja em rascunho ou suspensa saem do catálogo público (o painel usa `/products/mine`), pedido sem pagamento expira e devolve o estoque (`ORDER_UNPAID_HOURS`), importação de produtos por `.xlsx` ([`pbi/PBI-81.md`](pbi/PBI-81.md)). Em PR da branch `feat/storefront-hardening` para a `staging`. |
| 83 | Produtos em destaque na página inicial da loja: o lojista escolhe e ordena até 10 produtos no painel (`/panel/featured`); eles vêm primeiro na lista, sem título, e sem escolha entram os mais vendidos dos últimos 30 dias ([`pbi/PBI-83.md`](pbi/PBI-83.md), plano em [`ideas/produtos-em-destaque.md`](ideas/produtos-em-destaque.md)). Precisa aplicar a migração `20261208120000` e rodar `prisma generate`. Os PBIs 84 (Para você), 85 (Comprar agora) e 86 (feed no celular) vêm depois. |
| 84 | "Para você" na página inicial de cada loja: produtos parecidos com o que o cliente comprou, pôs no carrinho e olhou naquela loja entram misturados, um a um, com os escolhidos do lojista; chave em `/account`, visitas guardadas por 90 dias e controle no painel ([`pbi/PBI-84.md`](pbi/PBI-84.md)). Sai da branch do PBI-83. Precisa aplicar a migração `20261208130000` e rodar `prisma generate`; favoritos ainda não entram nos sinais. |
| 85 | Comprar agora: botão na página do produto que leva ao checkout só com aquele item, sem tocar no carrinho ([`pbi/PBI-85.md`](pbi/PBI-85.md)). Sai da branch do PBI-84. Sem migração; cupom e promoção por unidades ainda não passam por esse caminho (ainda sem PBI). |
| 86 | Feed em tela cheia no celular: um produto por tela com rolagem que encaixa, foto grande, Comprar agora e Adicionar ao carrinho sobre a foto, páginas seguintes carregadas antes do fim; a grade fica no computador e em qualquer busca ou filtro ([`pbi/PBI-86.md`](pbi/PBI-86.md)). Sai da branch do PBI-85. **Não foi visto num celular** e o peso das fotos em tela cheia não foi medido. |
| 28 | Ferramentas de ML para os agentes: `ml.forecast_demand` (vendedor) e `ml.estimate_delivery` (visitante e vendedor), com a versão do modelo na auditoria e resposta "indisponível" quando o serviço não está no ar; política v4 ([`pbi/PBI-28.md`](pbi/PBI-28.md)). Precisa de `ML_URL` na API. |
| 29 | Recomendação de reposição: ponto de reposição e estoque de segurança (fórmula de negócio sobre a previsão do modelo), `ml.recommend_restock` e pedidos de compra que exigem a aprovação do vendedor; precisa aplicar a migração `20261201120000` ([`pbi/PBI-29.md`](pbi/PBI-29.md), [`ml/reposicao.md`](ml/reposicao.md)). |
| 22 | Prompts versionados: um arquivo por versão, registro com a versão em uso, trava por hash que impede editar uma versão publicada, versão registrada em toda execução, chamada ao modelo e entrada de auditoria, e rollback sem deploy ([`pbi/PBI-22.md`](pbi/PBI-22.md), [`prompts.md`](prompts.md), [ADR-017](adr/ADR-017-versioned-prompts.md)). |
| 16 | Evidência exportável: consulta do log de auditoria por pedido, usuário, ferramenta e período, exportação em JSON e CSV (a exportação também é auditada) e a página do admin ([`pbi/PBI-16.md`](pbi/PBI-16.md)). |
| 37 | Segurança: filtro de injeção de prompt nos resultados das ferramentas, limite de requisições por endereço no site, cabeçalhos de segurança e uma varredura de segredos no CI, com os limites descritos em [`seguranca.md`](seguranca.md) ([`pbi/PBI-37.md`](pbi/PBI-37.md)). |
| 15 | Redação de dados pessoais em logs, prompts e auditoria, tabela de retenção por tipo de dado e job de expiração diário ([`pbi/PBI-15.md`](pbi/PBI-15.md), [`privacidade-e-retencao.md`](privacidade-e-retencao.md)). |
| 40 | Modo demo: "Try without signing up" cria um vendedor anônimo de 24 horas com uma loja de produtos e cerca de 50 pedidos inventados; limites de demos vivas, por minuto e por endereço, de perguntas por hora e um orçamento diário de modelo; um job por hora apaga as demos vencidas ([`pbi/PBI-40.md`](pbi/PBI-40.md), [`modo-demo.md`](modo-demo.md)). |
| 36 | Conectores de dados: a interface `DataSourceConnector`, o conector CSV (planilha exportada, não `.xlsx`) e a importação de produtos em `/panel/import`, com conferência por linha; sem o conector de ERP simulado (`[cut]`) ([`pbi/PBI-36.md`](pbi/PBI-36.md), [`conectores.md`](conectores.md)). |
| 39 | Observabilidade: página "Executions" no admin com cada execução passo a passo (pedido, chamadas ao modelo com tokens e custo, chamadas de ferramenta com agente e versão do prompt) e envio opcional dos traces a um coletor OpenTelemetry (OTLP/JSON, nunca rodou); sem Langfuse ([`pbi/PBI-39.md`](pbi/PBI-39.md), [`observabilidade.md`](observabilidade.md)). |
| 24 | Dados simulados para os modelos: vendas com sazonalidade, promoções e faltas de estoque, entregas com cauda de atrasos, a mesma semente dá os mesmos dados e um teste prova que o alvo não é fórmula das features ([`pbi/PBI-24.md`](pbi/PBI-24.md), [`ml/dados-simulados.md`](ml/dados-simulados.md)). |
| 25 | Previsão de demanda: regressão linear sobre `log1p` das vendas contra três linhas de base, divisão no tempo e validação cruzada em série temporal; o modelo erra 15% menos no teste final, mas vence só 3 de 5 janelas da validação cruzada ([`pbi/PBI-25.md`](pbi/PBI-25.md), [`ml/previsao-de-demanda.md`](ml/previsao-de-demanda.md)). |
| 26 | Prazo de entrega: regressão linear sobre distância, peso, expresso, sexta e correria, com um "até" que cobre 80% dos pacotes; erra 4,5% menos que a promessa atual da loja em MAE, mas fica atrás dela em "dentro de 1 dia" ([`pbi/PBI-26.md`](pbi/PBI-26.md), [`ml/prazo-de-entrega.md`](ml/prazo-de-entrega.md)). |
| 27 | Serviço de ML em FastAPI: `POST /forecast` e `POST /delivery/estimate`, modelos salvos com joblib e metadados (versão, métricas contra a linha de base, hash dos dados, versões das bibliotecas), só na rede interna ([`pbi/PBI-27.md`](pbi/PBI-27.md), [`ml/servico-de-ml.md`](ml/servico-de-ml.md)). |
| 30 | Risco de atraso na entrega: regressão logística com ROC-AUC 0,73, calibração por faixa (diferença média de 1,1 ponto) e `POST /delivery/risk`; o risco de falta de estoque (`[cut]`) não foi feito ([`pbi/PBI-30.md`](pbi/PBI-30.md), [`ml/risco-de-atraso.md`](ml/risco-de-atraso.md)). |
| 31 | Ciclo de vida dos modelos: portão no CI que bloqueia um modelo que perde skill, retreino semanal com relatório (sem promover), promoção manual com o nome de quem aprovou e monitoramento de desvio por PSI ([`pbi/PBI-31.md`](pbi/PBI-31.md), [`ml/ciclo-de-vida-dos-modelos.md`](ml/ciclo-de-vida-dos-modelos.md), [`ml/relatorio-de-metricas.md`](ml/relatorio-de-metricas.md)). |
| 23 | Busca de conhecimento (RAG): pedaços de produtos, políticas da loja e FAQ com vetores no pgvector, busca com citações e a ferramenta `store.search_knowledge`; com o embedding offline (lexical) o recall@3 é 92% em 25 perguntas minhas, e o embedding do Gemini nunca rodou. Precisa aplicar a migração `20261201130000` ([`pbi/PBI-23.md`](pbi/PBI-23.md), [`rag.md`](rag.md)). |
| 38 | Conjunto de avaliação: 49 casos offline (roteamento, ferramentas e parâmetros, injeção de prompt, memória) que passam e rodam no CI, e uma execução ao vivo contra o modelo escrita e nunca rodada; nenhum número de um modelo real foi medido ([`pbi/PBI-38.md`](pbi/PBI-38.md), [`evals.md`](evals.md)). |
| 34 | Memória de longo prazo: o assistente do vendedor lembra fatos curtos só depois do cartão de aprovação, esquece por ferramenta ou pela API com auditoria que não guarda o texto, um filtro recusa o que parece instrução e o isolamento entre usuários é testado em linhas; precisa aplicar a migração `20261201140000` ([`pbi/PBI-34.md`](pbi/PBI-34.md), [`memoria-de-longo-prazo.md`](memoria-de-longo-prazo.md)). |
| 33 | Agente de análise e passagem entre agentes: o assistente do vendedor entrega uma tarefa, até 5 produtos e um período ao analista (só leitura, sem conversa), com privilégio mínimo, grafo sem ciclo, passagem que não se aninha e orçamento de passos; 6 casos multiagente nas avaliações ([`pbi/PBI-33.md`](pbi/PBI-33.md), [`agente-de-analise.md`](agente-de-analise.md)). |
| 35 | Fluxos e automações: motor de fluxos que guarda cada passo, relatório semanal e resumo diário (consulta, análise, rascunho e envio só depois da aprovação, sem modelo), lembretes de reposição, pedidos parados e carrinhos abandonados para o vendedor, e automações agendadas pelo chat; precisa aplicar a migração `20261201150000` ([`pbi/PBI-35.md`](pbi/PBI-35.md), [`fluxos-e-automacoes.md`](fluxos-e-automacoes.md)). |
| 11 | Log de auditoria que só aceita inserção (primeiro PBI do épico E3): tabela `audit_log`, `AuditService.record`, gatilhos que recusam `UPDATE`, `DELETE` e `TRUNCATE`, teste no PostgreSQL ([`pbi/PBI-11.md`](pbi/PBI-11.md), [ADR-010](adr/ADR-010-append-only-audit-log.md)). Em pull request; nenhuma ferramenta grava nele ainda. |
| 12 | ID de correlação na API e no BFF, propagado para auditoria, e-mail e pagamentos; traces de execução no MongoDB ([`pbi/PBI-12.md`](pbi/PBI-12.md)). Em pull request, depende do PBI-11. |
| 17 | Interface LLM: porta com Gemini (nunca rodou), falso e "indisponível"; timeout, retry, fallback, saída estruturada validada, registro de tokens e custo, cache ([`pbi/PBI-17.md`](pbi/PBI-17.md), [ADR-011](adr/ADR-011-llm-behind-a-port.md)). Em pull request, depende do PBI-12. |
| 18 | Camada de ferramentas: contrato, registro, executor (papel, validação, idempotência, aprovação, auditoria) e seis ferramentas do cliente ([`pbi/PBI-18.md`](pbi/PBI-18.md), [ADR-012](adr/ADR-012-tool-layer.md)). Em pull request, depende dos PBIs 11, 12 e 17; as ferramentas com aprovação ficam retidas até o PBI-13. |
| 13 | Aprovação humana: tabela `Approval`, fluxo propor, decidir e executar (`/approvals`), confirmação do valor acima do limite, validade ([`pbi/PBI-13.md`](pbi/PBI-13.md), [ADR-013](adr/ADR-013-human-approval.md)). Em pull request, depende dos PBIs 11, 12, 17 e 18. |
| 14 | Política de governança versionada (`policy/versions/v1.ts`), validada contra as ferramentas ao subir a API e aplicada pelo executor: papéis, tetos de valor, limites de chamadas, aprovação forçada ([`pbi/PBI-14.md`](pbi/PBI-14.md), [ADR-014](adr/ADR-014-governance-policy.md)). Em pull request, depende dos PBIs 11, 12, 13, 17 e 18. |
| 19 | Roteador de intenção: modelo pequeno com saída estruturada, limiar de confiança (rota, perguntar ou humano), rotas por papel, toda decisão auditada ([`pbi/PBI-19.md`](pbi/PBI-19.md)). Em pull request, depende dos PBIs 11 a 18. A qualidade da classificação não foi medida. |
| 20 | Laço do agente com limites de passos e custo, agente em todo passo auditado e, desde 2026-11-25, o agente da loja (só leitura) atrás de `POST /stores/:slug/chat`, público ([`pbi/PBI-20.md`](pbi/PBI-20.md), [ADR-015](adr/ADR-015-store-chat-for-visitors.md)). Nunca rodou com um modelo de verdade. |
| 21 | Memória de curto prazo: conversas no MongoDB isoladas por usuário, janela com resumo automático, `GET/DELETE /conversations`, `conversationId` no chat, apagar a conta apaga as conversas ([`pbi/PBI-21.md`](pbi/PBI-21.md)). Em pull request, depende dos PBIs 11 a 20. |
| 10 | Interface web: botão de chat do assistente em toda página de loja (substituiu a página `/assistant`, que foi removida em 2026-11-25); `/panel/sales` e `/panel/stock` no painel do lojista ([`pbi/PBI-10.md`](pbi/PBI-10.md)). As telas não foram vistas num navegador. |

Medido em 2026-11-14 na branch do PBI-09 (o backlog tinha 15 épicos, 64 PBIs e 209 tarefas; hoje tem 16 épicos, 71 PBIs e 236 tarefas): API com 212 testes unitários e 68 de integração, BFF 23, web 57, `pnpm test:scripts` 86, `pnpm test:commitlint` 7; o `scripts/import_backlog.py --verify` relatou 260 itens e 0 problemas. Esses números são daquela data e não foram medidos de novo.

Ideias paradas, ainda sem tarefas: épico E13 (recuperação de carrinho por WhatsApp, [`ideas/cart-recovery-whatsapp.md`](ideas/cart-recovery-whatsapp.md)) e épico E14 (tickets de suporte com triagem por IA, [`ideas/support-tickets-ai.md`](ideas/support-tickets-ai.md)).

## Próximo passo

**O PBI-59 (lojas e propriedade) e o PBI-60 (vitrine no link da loja) estão prontos e validados** ([`pbi/PBI-59.md`](pbi/PBI-59.md), [`pbi/PBI-60.md`](pbi/PBI-60.md)). Um vendedor se cadastra com uma loja em `/<slug>`, e um comprador abre esse link, entra, enche o carrinho e compra dentro da loja. As duas escolhas do [ADR-005](adr/ADR-005-stores-and-storefronts.md) (link por caminho, uma conta de cliente para todas as lojas) foram adotadas por instrução do dono; qualquer uma ainda pode mudar.

**A base de e-commerce está pronta na `staging`** (PBIs 65, 70, 61, 66, 67, 68 e 69, 2026-11-16; decisões no [ADR-007](adr/ADR-007-sign-up-flows-and-global-customer-account.md)). O lojista se cadastra em `/sell`, monta a loja no painel (`/panel`), e o cliente compra no link da loja com uma conta global (`/account`). Os documentos de cada PBI trazem as evidências e os limites. O que uma próxima sessão deve lembrar:

- Nenhuma dessas telas foi vista num navegador em todas as larguras: o produto, o carrinho e o checkout não foram vistos no celular; o envio de 2 MB não foi testado de ponta a ponta.
- Os testes de isolamento entre lojas são unitários (Prisma simulado); falta um teste de integração no PostgreSQL com duas lojas, inclusive para `/store-customers` e `/orders/store`.
- O admin perdeu as páginas de produto (`/seller/products` agora redireciona para o painel, que é só do lojista).
- As fotos ficam no banco; um armazenamento de objetos é o passo seguinte se o tráfego pedir. O token de sessão continua válido depois de apagar a conta, até expirar.
- A `API` ainda tem mensagens em português (por exemplo "Produto sem estoque"); traduzir quando mexer nelas.
- O `01-requirements.md` ainda está em inglês e não reflete este plano; atualizá-lo exige traduzir o arquivo inteiro.
- No computador do dono a pasta `dist` dos apps pertence ao root (o contêiner escreve nela), então o `build` local da API e do BFF falha por permissão; o CI faz o build.

A seguir, antes do PBI-10:

- **PBI-63** e **PBI-64** (e-mail e deploy do QA): faltam coisas do dono. Preencher no Render as variáveis de e-mail (`MAIL_PROVIDER`, `MAIL_API_URL`, `MAIL_API_TOKEN`, `APP_URL` só com o endereço do site, sem caminho), conferir que o QA atualiza sozinho depois de um merge e testar a recuperação de senha lá ([`qa-email.md`](qa-email.md), [`qa-deploy.md`](qa-deploy.md), [ADR-006](adr/ADR-006-qa-auto-deploy.md)). O gatilho de deploy nunca é removido.

Depois, PBI-42 e PBI-43 com o dono (o primeiro deploy). O PBI-10 (página de chat com streaming) ainda precisa de um agente falso atrás de uma porta e de um ADR de streaming; ele espera. O dono ainda precisa dizer o que tem de existir antes do primeiro deploy público (ver [`open-questions.md`](open-questions.md)).

O PBI-09 está descrito em [`pbi/PBI-09.md`](pbi/PBI-09.md), com evidências e limites. Os que uma próxima sessão deve lembrar:
- `StripePaymentProvider.charge` e `.refund` nunca foram executados contra o Stripe (não há chaves); só a assinatura do webhook é testada. O dono fornece as chaves de teste; então rodar um pagamento real, uma recusa, um estorno e um webhook. O modelo (PBI-17) está na mesma situação: sem chave do Gemini, então usar um falso atrás da porta.
- Um pedido não pago mantém o estoque até ser cancelado; nada expira os antigos.
- O painel do lojista (PBI-61) envia e entrega pedidos pela página `/panel/orders`.

Limites do PBI-59 que uma próxima sessão deve lembrar: o dono da loja de demonstração (`demo-seller@orbit.invalid`) não consegue entrar; um admin não tem loja, então não cria nem edita produtos; uma nova página de primeiro nível do web precisa ser adicionada aos links reservados da API (`store-slug.ts`) e a `apps/web/lib/routes.ts`.

## O que está fora da `staging` (2026-11-17)

Todo o trabalho que estava só na pasta de trabalho depois do PR #414 foi reunido no **PBI-72** ([`pbi/PBI-72.md`](pbi/PBI-72.md)): conta única do Orbit, onboarding, frete, vitrine, categorias por loja, destaques, imagens, pagamento por loja, área do dono, mensalidade, entrega, nota fiscal, termos e privacidade. O PBI-72 foi escrito com a instrução "só código, sem testes": o documento dele lista o que não foi rodado e os testes que vão quebrar. O que ainda não existe está nos Limites dele.

**Banco de desenvolvimento do dono:** as migrações `20261116140000` e `20261116150000` já foram aplicadas por `docker exec ... prisma migrate deploy`; as da `staging` e do #414 também. O QA do Render só as recebe quando isto for mergeado. Há contas e lojas de teste (`seller1@`, `joao@`, `maria@`, `dora@` e outras `@test.local`, senha `password123`) e as 4 categorias com 12 produtos que inseri por SQL na loja `manezinho-da-ilha`, que é a loja real do dono (`leutzeleutz@gmail.com`; nunca use a senha dele).

**Testes que vão quebrar (não corrigidos, nada foi rodado nesta parte):** `test/stores.e2e-spec.ts` (corpo público da loja sem os campos novos), `src/stores/stores.service.spec.ts` (o `list` agora filtra por `published` e traz o template), os specs de pedidos (`tx.store.findUniqueOrThrow` e o argumento de entrega), `test/isolation.e2e-spec.ts` e `test/cart.e2e-spec.ts` (categorias criadas sem loja; já troquei `findUniqueOrThrow` por `findFirstOrThrow` no cart) e qualquer teste que use `GET /categories`. O `tsc` de API, BFF e web passou; o lint não rodou.

**Ainda não existe:** carrossel de banners e banners de categoria; cupom e favoritos; teste de integração com duas lojas no PostgreSQL; a tela de produto, carrinho e checkout vistas no celular; fechar loja; efeito real do "o que vender"; o `01-requirements.md` (inglês), o ADR-007, o backlog e as issues não falam das mudanças acima.

**Combinados com o dono:** conversa em português; nenhuma tag ou texto que separe "cliente" de "lojista" na interface; só código quando ele pedir; issues, Project e PR só quando ele mandar (o PR vem depois de issues e cards); a permissão de mergear que ele deu valia só para os PBIs 65 a 69.

## Como uma tarefa e um PBI são feitos

- Planeje a partir da issue; branch `task/<nn>-<slug>` a partir da branch do PBI, que sai da `staging`. Nunca dê push na `main` nem na `staging`.
- Escreva os critérios de aceite do PBI na issue antes de começar. Comente em cada issue de tarefa, mova no Project, abra o pull request (o que foi feito, como foi testado, o que **não** foi verificado, que houve IA), espere os seis checks, mergeie pelo `gh api` (o `gh pr edit` falha aqui), apague a branch da tarefa, feche a issue.
- Uma issue nova para o Project precisa de `gh project item-add` e depois `scripts/setup_project.py` para definir Fase e Prioridade. Uma tarefa adicionada ao backlog é criada pelo `scripts/import_backlog.py`; o `--verify` dele deve terminar com 0 problemas.
- No fim de um PBI, confira **cada** critério de verdade: no back end, a stack completa do Compose pelo BFF; no front end, um navegador real. Escreva o `docs/pbi/PBI-nn.md` e abra o pull request do PBI para a `staging`.

## Armadilhas do ambiente

- O Node padrão é o 16. Ponha o Node 20 no `PATH` antes de `pnpm` ou `git commit`.
- O daemon do Docker não enxerga o `/tmp` do sandbox. Verifique a stack completa num clone **dentro da pasta do repositório** (por exemplo `.verifyNN`, listado em `.git/info/exclude`), depois rode `docker compose -p <projeto> down -v --rmi local` e apague o clone.
- A stack do próprio dono usa as portas 3000 a 3002 e o contêiner `orbit-postgres-db`. Num clone de verificação, mude as portas publicadas (13000 a 13002), `POSTGRES_PORT`, `MONGO_PORT` e o `container_name`. Nunca pare os contêineres do dono.
- Comandos que passam de uns dois minutos vão para segundo plano: espere a notificação em vez de ficar consultando. O check do Docker leva uns quatro minutos por pull request.
- O Next.js aqui é a versão 16: leia `apps/web/node_modules/next/dist/docs` primeiro (`middleware` virou `proxy`, `cookies()` e os parâmetros de rota são assíncronos).
- `@nestjs/jwt` e `@nestjs/mapped-types` na versão 12 são só ES module; use a 11 e a 2.x. Código fora de `apps/api-tasks/src` precisa ficar fora do `tsconfig.build.json`. Um componente de cliente não pode importar código só de servidor, como `next/headers`.
- Não dê push antes de o lint local terminar: um pull request aberto cedo demais já falhou no CI por isso.
- No computador do dono, os contêineres precisaram de regras de firewall à mão (`sudo iptables -I DOCKER-FORWARD ...` para a ida e para a volta da rede do Orbit) e de `sysctl net.bridge.bridge-nf-call-iptables=0`; as duas coisas somem no reboot. Sem elas, a API não alcança o banco nem a internet (o e-mail falha com timeout).
- `scripts/dev up` (só o dono roda) sobe a stack de desenvolvimento e **não** reconstrói imagens: depois de mudar o código da API, `docker compose up -d --build --force-recreate api-tasks`.

## Disco

Em 2026-11-14 o disco estava 97% cheio (uns 7,6 GB livres) porque o cache de build do Docker tinha crescido para uns 39 GB. Limpar o cache de build e três imagens antigas de verificação levou a uns 43 GB livres (81%). Uma verificação da stack completa custa alguns GB. Se o espaço livre chegar perto de 5 GB, pare e avise o dono. O Docker guarda os dados em `/var/snap/docker/common/var-lib-docker` (instalação por snap).

O dono tem um SSD de 1 TB para projetos de IA e pode mover os dados do Docker para lá. Os passos: conectar e montar com sistema de arquivos ext4 por UUID no `fstab`; fazer backup dos volumes dos bancos; parar o Docker; `rsync` do diretório para o SSD; apontar a raiz de dados do Docker para ele; iniciar o Docker; conferir que os contêineres e volumes estão intactos; só então apagar o diretório antigo. Formatar apaga o disco, então o dono confirma esse passo.

## Riscos conhecidos (detalhes nos documentos dos PBIs)

- `POST /auth/anonymous` é público e cria uma linha por chamada. Login, cadastro e recuperação de senha têm limite por e-mail, em memória (5 senhas erradas em 15 min; 3 pedidos de recuperação e 5 cadastros por hora; [#428](https://github.com/Carlos-Alexandre-Leutz/Orbit/issues/428)), mas ainda não há limite por IP (o IP do cliente não chega à API) nem segundo fator na área do dono. Os tokens de recuperação agora ficam só como hash. A API da loja não envia CORS sem `ALLOWED_ORIGINS`, mas a porta continua publicada pelo compose.
- As mensagens de erro da API e os e-mails ainda estão em português e as páginas em inglês; o produto deve ser todo em inglês, então falta traduzir (a regra está no `AGENTS.md`).
- Ainda não verificado: o deploy da staging (o placeholder só escreve uma nota; o QA é atualizado pelo job `redeploy`, que depende dos secrets do dono), o acerto de cache do Turborepo no CI, o cookie `Secure` em https, o layout no celular e a expiração de 24 horas de uma conta de visitante.

## Ritmo até aqui

Horários de merge em 2026-11-14 (do histórico do Git da `staging`): PBI-05 às 11:27, PBI-06 às 12:36, PBI-07 às 13:24, PBI-55 às 18:54, PBI-08 às 19:33. Entre 13:24 e 18:54 o tempo foi sobretudo para reescrever o backlog, as ideias paradas, o espaço em disco e pausas. Sem interrupções, um PBI de 3 a 5 tarefas, com a validação da stack completa e o documento, levou uns 40 a 70 minutos, cerca de 13 minutos por tarefa. Em 2026-11-14 o backlog tinha 38 PBIs e 139 tarefas restantes, sem contar os épicos parados E13 e E14; uns 33 desses PBIs não dependem do dono (o servidor, o deploy, os backups e o vídeo de lançamento dependem). Uma estimativa realista para eles é de 45 a 60 horas de trabalho ativo, porque os PBIs de agente, RAG, aprendizado de máquina e avaliação são mais lentos que os da loja. É uma estimativa a partir de cinco pontos, não uma promessa.
