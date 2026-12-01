# Ideia: agente de captação de lojistas

**Status: ideia aprovada pelo dono para planejar (PBI-75).** Nada aqui está construído e nenhuma mensagem é enviada a ninguém antes de o plano, as regras de consentimento e a aprovação do dono existirem.

## A ideia

Um agente que acha possíveis lojistas na internet, monta uma loja de demonstração no Orbit para cada um e os convida, com um link para a loja e um link do primeiro mês grátis.

## Decisões do dono (2026-12-01)

- **Canal:** primeiro e-mail. O agente busca na internet, acha o contato público do negócio e manda o e-mail. **O WhatsApp só entra depois de um "ok" da pessoa** (resposta ou opt-in), nunca como primeira mensagem.
- **A loja de demonstração fica** se a pessoa aceitar: ela é ligada à conta de quem aceitou.
- **Se a pessoa não aceitar em 30 dias, a loja é apagada**, junto com os dados do prospect.

## Por que o WhatsApp vem depois

A política do WhatsApp Business exige opt-in antes de mensagens proativas, e denúncias derrubam a qualidade do número e podem banir a conta inteira do Meta Business. A LGPD também pede uma base legal para tratar os dados e um jeito simples de a pessoa pedir para sair. As regras da Meta devem ser conferidas na fonte quando o PBI começar; as de [`cart-recovery-whatsapp.md`](cart-recovery-whatsapp.md) foram escritas de memória.

## Fluxo previsto

1. **Descobrir:** busca por nicho e cidade em fontes públicas; o agente guarda só o necessário (nome do negócio, contato público, produtos e fotos públicas, de onde veio).
2. **Montar a loja de demonstração:** rascunho em `/<slug>`, em um estado "demo", sem aparecer em lista alguma (o Orbit não lista lojas).
3. **Aprovação humana:** o dono revisa o lote (prospect, loja e texto) antes de qualquer envio.
4. **E-mail:** loja de demonstração, vantagens, link do primeiro mês grátis e link para não receber mais.
5. **Aceitou:** o link de reivindicação cria a conta ou liga a loja à conta existente; a loja deixa de ser demo.
6. **Respondeu "ok" para o WhatsApp:** só então o canal do WhatsApp (API oficial, templates aprovados) é usado.
7. **Não aceitou em 30 dias, ou pediu para sair:** um job apaga a loja e os dados, registra na auditoria e põe o contato numa lista de bloqueio (guardada como hash, para não escrever o contato de novo).

## Regras do projeto que valem aqui

- Cada ação do agente é uma ferramenta validada, com permissão por papel, idempotência e auditoria; enviar e-mail tem efeito colateral e exige aprovação humana.
- O conteúdo achado na internet é dado, nunca instrução.
- Segredos (chaves de e-mail e de busca) nunca vão para o Git.

## Perguntas em aberto

- Quais fontes de busca são permitidas pelos termos de uso de cada uma (raspar o Instagram ou o Google Maps pode violá-los)?
- Qual a base legal da LGPD (legítimo interesse?) e o que o aviso do e-mail precisa dizer; vale uma conferência com um advogado.
- Qual domínio e provedor de e-mail enviam, e como proteger a reputação do domínio (SPF, DKIM, limite diário)?
- Quantos prospects por lote, e o prazo de 30 dias conta do envio ou da criação da loja?
