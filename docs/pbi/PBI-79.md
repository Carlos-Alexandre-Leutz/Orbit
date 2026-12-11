# PBI-79: Inglês e português do Brasil, tema claro e escuro

Branch do PBI: `pbi/79-languages-and-theme` → `staging` (um PR só, quando todas as tarefas estiverem feitas). Cada tarefa tem a própria branch `task/79-*` e o PR dela vai para a branch do PBI.

## Por que

O Orbit tem dois públicos: o inglês é para o currículo (recrutadores) e o português do Brasil é para vender a lojistas. Os dois precisam funcionar de ponta a ponta. A regra do repositório continua: nada em português no código, só na tela. E cada pessoa escolhe entre tema claro e escuro, perto do nome no cabeçalho.

## Como funciona

- Os textos de tela ficam em `apps/web/messages/en.json` e `apps/web/messages/pt-BR.json`, com a **mesma chave** nos dois (chaves em inglês, planas, como `menu.cartCount`). O inglês é a fonte: uma chave que falta em outro idioma cai no inglês.
- No servidor, `getT()` devolve o tradutor do idioma da pessoa; no cliente, `useT()` (o `I18nProvider` do layout raiz leva as mensagens). Os `{placeholders}` são trocados por `format`.
- O idioma vem do cookie `orbit-locale`; sem cookie, do `Accept-Language` do navegador (qualquer `pt` vira `pt-BR`; o resto, inglês). O tema vem do cookie `orbit-theme` (padrão: claro). Os dois cookies valem para quem não tem conta, duram um ano e são gravados pelo `PreferencesControls`.
- O tema vai no atributo `data-theme` do `<html>`, escrito pelo servidor, então a página já chega no tema certo, sem piscar. O claro usa a escala de cinzas invertida que a vitrine já usava; o escuro é a escala do Tailwind. A vitrine agora segue o tema da pessoa.
- Um teste (`lib/i18n/i18n.test.ts`) exige as mesmas chaves e os mesmos `{placeholders}` nos dois arquivos e que nenhuma mensagem fique vazia.

## Tarefas

1. **Base e cabeçalho (feita):** catálogos, tradutor, cookies, seletor de idioma e tema nos dois cabeçalhos, menu, aviso de loja simulada, botão de sair, telas de loja indisponível ou em rascunho.
2. **Vitrine, carrinho, checkout, pedidos, login, cadastro, esqueci a senha, conta, termos e privacidade (feita).** Os termos e a política de privacidade em português são tradução de um modelo: revisar com um advogado. A política passou a dizer que o site usa, além do cookie de sessão, dois cookies de preferência (idioma e tema).
3. **Painel do lojista (feita):** visão geral, produtos, categorias, importação, pedidos, vendas, estoque, clientes, entrega, destaques, pagamentos, cobrança, configurações e o assistente do painel.
4. **Studio e área do admin (feita).** Os erros da API que têm código (`RATE_LIMITED`, `UNAUTHORIZED`...) saem no idioma da pessoa.
5. Esta documentação e o estado do projeto (feita).
6. **Mensagens de validação da API e e-mails no idioma da pessoa (feita).** A conta guarda o idioma (`User.language`, `en` ou `pt-BR`, migração `20261204120000_add_user_language` que o dono roda): o cadastro grava o idioma do pedido e cada login o atualiza para o do aparelho. O web manda o idioma no `Accept-Language`, o BFF repassa e a API o guarda por requisição (`i18n/language.ts`). Com isso a validação (`email must be an email`...) sai em português quando a pessoa usa português (`i18n/validation-messages.ts`; uma regra sem tradução continua em inglês) e os e-mails de recuperação de senha e de pedido saem no idioma da conta (`mail.service.ts`).

## Limites

- O que o lojista escreve (nomes e descrições de produto, textos da loja) não é traduzido: é conteúdo dele.
- As mensagens de erro que um serviço escreve à mão (por exemplo "This e-mail already has an Orbit account") e o texto dos relatórios do assistente continuam como estão: só a validação do formato e os e-mails fixos seguem o idioma.
- Preços continuam em dólar (`USD`) em toda loja: a moeda por loja é outro assunto.
- A escolha da tela vale por navegador (cookie). Para os e-mails, o idioma da conta é o do último aparelho em que a pessoa entrou; quem já tinha conta fica em inglês até o próximo login.
- Os dois temas foram vistos no navegador só em parte: a home do Orbit nos dois temas, e o painel, as configurações e a loja demo no tema que cada área abre. O studio e as demais telas das lojas não foram vistos.
