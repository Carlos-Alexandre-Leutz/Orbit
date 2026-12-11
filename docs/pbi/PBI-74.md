# PBI-74: Mensagens de erro amigáveis e alertas

Pull request: `pbi/74-friendly-errors` → `staging`.

## Por que

No QA, uma falha do Mercado Pago chegou à tela com o texto cru do provedor (`unsupported_credit_card_for_recurring_payment`, `local_rate_limited`), numa linha vermelha pequena embaixo do formulário. O lojista não sabia o que fazer.

## O que foi entregue

- **Mapa de erros do provedor** (`apps/api-tasks/src/errors/provider-errors.ts`): códigos e frases do Mercado Pago viram uma mensagem em inglês que a pessoa entende e pode agir. O texto cru do provedor **nunca** passa para a tela; sem correspondência, vale uma mensagem padrão. Usado na mensalidade (`BillingService`) e no pagamento do pedido (`MercadoPagoPaymentProvider`).
- **Um formato só de erro na API** (`HttpErrorFilter`, em `main.ts`): `statusCode`, um `code` estável e uma `message` segura. Mensagens de validação viram uma frase; os campos extras que um serviço já mandava (`code`, `from`, `to`) continuam; um erro inesperado responde `INTERNAL_ERROR` com uma frase genérica e a causa fica só no log.
- **BFF:** `callStoreApi` repassa o `code` e a `message` da API e dá um nome ao status quando a resposta não traz código.
- **Web:** `lib/error-messages.ts` (`errorMessage`, `errorFromResponse`) troca a mensagem dos códigos genéricos (erro interno, indisponível, limite, sessão) por uma frase clara e mantém a mensagem das recusas específicas. `AlertProvider` mostra o erro num diálogo com OK (foco no botão, Esc fecha), e `ErrorAlert` o abre onde o formulário imprimia a linha vermelha.
- **Onde o alerta entrou:** formulários de cartão (Mercado Pago, Stripe, pagamento simulado, finalizar pedido), login e cadastro, carrinho, ações do pedido, produto, categorias, onboarding da loja e os controles do painel.

## Testes rodados localmente

API: 46 testes dos pacotes `errors`, `payments` e `billing`. BFF: 37. Web: 93 (vitest), `tsc`, `eslint` e `next build`. A tela do diálogo não foi vista num navegador.

## Limites

- Só os formulários listados usam o diálogo; `AddToCart`, `ImageUpload`, `AdminStoreActions`, `PlanPriceForm` e `PaymentProviderForm` ainda imprimem o erro na linha vermelha.
- Os códigos do Stripe não passam pelo mapa: o formulário do Stripe mostra o texto que o Stripe.js devolve.
- Mensagens antigas da API em português continuam em português até alguém mexer nelas.
- O mapa cobre os códigos do Mercado Pago que apareceram; um código novo cai na mensagem padrão.
