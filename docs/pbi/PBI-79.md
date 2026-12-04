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
2. Vitrine, carrinho, checkout, pedidos, login, cadastro e conta.
3. Painel do lojista.
4. Studio e área do admin; erros da API e e-mails no idioma da pessoa.
5. Esta documentação e o estado do projeto.

## Limites

- O que o lojista escreve (nomes e descrições de produto, textos da loja) não é traduzido: é conteúdo dele.
- Enquanto as tarefas 2 a 4 não saem, o que não foi migrado para as chaves continua só em inglês.
- A escolha vale por navegador (cookie). Guardar na conta, para valer em outro aparelho e para os e-mails, pede uma coluna nova e uma migração; fica para a tarefa 4 se o dono quiser.
- O visual dos dois temas ainda não foi visto num navegador.
