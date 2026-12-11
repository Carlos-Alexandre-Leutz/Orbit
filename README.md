# Orbit

> **Try it live and log in here: https://carlos-alexandre-leutz.github.io/Orbit/**
> The QA services sleep when idle, so the first visit can take about a minute while the page wakes them up and sends you to the login. See [Try it](#try-it-qa-login-and-test-card) for what to use there.
>
> **Roadmap and progress: [Orbit Product Backlog](https://github.com/users/Carlos-Alexandre-Leutz/projects/11)**

Orbit is a conversational commerce platform: sellers open a store, sell and ship, and customers and sellers get an AI assistant with governed tools, a full audit trail, RAG and scikit-learn forecasting. The store is complete and running, and the project keeps growing PBI by PBI. It is a portfolio project: the data is simulated and payments are in test mode. See [`docs/01-requirements.md`](docs/01-requirements.md) for what it must do.

## What it does today

**The store**

- **Accounts.** One Orbit account works in every store. Sellers sign up at `/sell`; customers sign up and log in inside a store (`/<store>/register`, `/<store>/login`). Roles (customer, seller, admin), signed sessions, password recovery by e-mail, and `/account` with the customer's orders across stores.
- **Storefronts.** Each store lives at its own link, `/<store>`, with search, categories, product pages with photo galleries, a cart and checkout. Orbit does not list stores: you reach a store only through its link.
- **Discovery.** Featured products chosen and ordered by the seller, a "For you" section built from what the customer viewed, carted and bought in that store, a Buy now button that skips the cart, and a full-screen product feed on phones.
- **Seller panel (`/panel`).** Summary and checklist, products and stock (with low-stock and sold-out warnings), product import from a spreadsheet, orders (ship and deliver), customers, featured products, sales and stock views, and store settings: logo, cover, color, slogan and contact.
- **Orders and payments in test mode.** Order state machine, idempotent payments behind a port, cancellation with refund, unpaid orders that expire and return stock, confirmation e-mail. Each seller receives payments with their own provider (Stripe or Mercado Pago, keys pasted in the panel and stored encrypted).
- **Delivery.** Shipping address, tracking code, an estimated arrival window computed in business days from the store's handling and delivery days (optionally per destination state), and a link to the seller's invoice. There is no ZIP-code quote and no carrier integration.
- **Seller plan.** A monthly plan (R$ 15, 30 days free) charged by Orbit's own Mercado Pago account, with the card typed into Orbit's form. A store opens to the public only with an active plan.
- **Languages and theme.** English and Brazilian Portuguese on every screen, light and dark theme, chosen in the header.
- **Owner area.** A hidden admin area that registers each store's plan by hand, lists the model calls and every agent execution step by step, exports the audit log, and records every admin action. It never shows payment keys.
- **Terms and privacy.** `/terms` and `/privacy` are templates that still need a lawyer's review.

**The agents and the platform behind them**

- **Store assistant.** A chat button on every store: a public, read-only assistant that answers about the store's products and policies.
- **Seller assistant.** In the panel, an assistant that reads the whole store (products, orders, sales, stock) and proposes changes that only apply after the seller approves them in the chat. It remembers short facts only after approval, and hands analysis tasks to a read-only analyst agent.
- **Governed tools.** Everything an agent can do is a validated tool with per-role permissions, idempotency and an audit record. Tools with side effects need human approval. A versioned governance policy sets limits, and external content (products, reviews, documents) is treated as data, never as instructions.
- **Append-only audit trail.** Database triggers refuse updates and deletes, and the trail can be queried and exported as JSON or CSV.
- **Versioned prompts, LLM interface and observability.** Prompts are versioned and hash-locked, the model sits behind a port with timeout, retry, fallback and cost tracking, and every execution is traced.
- **RAG** over products, store policies and FAQ, with citations.
- **Machine learning with scikit-learn.** A FastAPI service with demand forecast, delivery-time estimate and delay risk, restock recommendation with seller approval, a CI gate that blocks a model that loses to its baseline, and a drift monitor. Every model is compared with a baseline and reported honestly in [`docs/ml/`](docs/ml).
- **Workflows and automations.** Weekly report, daily summary, restock reminders, stalled orders and abandoned carts, with sending only after approval.
- **Demo mode.** "Try without signing up" creates a 24-hour seller with a sample store and invented orders.
- **Security and privacy.** Prompt-injection filter, rate limits, security headers, a secret scan in CI, PII redaction and a retention job ([`docs/seguranca.md`](docs/seguranca.md), [`docs/privacidade-e-retencao.md`](docs/privacidade-e-retencao.md)).

What was measured and what was not is written in each PBI document in [`docs/pbi/`](docs/pbi) and in [`docs/project-state.md`](docs/project-state.md). In short: the Stripe and Mercado Pago adapters and the Gemini model and embedding adapters have not run against a real account yet, and the assistants have so far been exercised with a fake model and offline evaluation cases.

## Where it is going

The platform is complete and the plan keeps growing. What comes next is tracked on the [project board](https://github.com/users/Carlos-Alexandre-Leutz/projects/11) and in [`docs/00-backlog.md`](docs/00-backlog.md): running the assistants and the payment adapters against real accounts, measuring them, and the next features.

## Try it (QA login and test card)

Open https://carlos-alexandre-leutz.github.io/Orbit/ and wait for the page to wake the services up. Everything there is simulated and no real money moves.

**Account.** There is no shared public login. Create your own test account, which takes a minute:

- As a seller: go to `/sell`, sign up and build a store in `/panel`.
- As a customer: open a store link, then use that store's `/register` page.

Use any e-mail you can read (password recovery sends a real e-mail) and a throwaway password.

**Test card (Mercado Pago test mode).** Where a card form asks for a payer e-mail, use the Mercado Pago test user `test_user_8835720489044059430@testuser.com`. Mercado Pago in test mode only accepts a test payer ("Both payer and collector must be real or test users"). Then use Mercado Pago's published test card:

| Field | Value |
|---|---|
| Card number | `5031 4332 1540 6351` (Mastercard) |
| Expiry | `11/30` |
| CVV | `123` |
| Cardholder name | `APRO` (approves the payment; `OTHE` is declined) |
| Document (CPF) | `12345678909` |

Never type a real card number or a password you use elsewhere. The same applies to the seller plan form. A store that receives with Stripe instead needs Stripe's test card `4242 4242 4242 4242`, and only works if its seller put Stripe **test** keys in the panel.

## Architecture

A pnpm monorepo, started from [`production-saas-template`](https://github.com/Carlos-Alexandre-Leutz/production-saas-template) (see [`docs/template-origin.md`](docs/template-origin.md)):

- `apps/web`: Next.js (App Router) and Tailwind CSS, the storefronts, the seller panel and the owner area.
- `apps/bff`: NestJS backend-for-frontend with Swagger at `/docs`.
- `apps/api-tasks`: NestJS core API with Prisma and PostgreSQL (with pgvector), plus MongoDB for execution traces and conversations.
- `services/ml`: Python FastAPI service with the scikit-learn models.
- Docker Compose files for local development, and GitHub Actions for CI and the QA deploy.

The decisions behind it are in [`docs/adr/`](docs/adr).

## QA environment

The QA link is https://carlos-alexandre-leutz.github.io/Orbit/
The QA services run on Render's free plan and sleep when idle. The page is a
[wake-up page](index.html): it calls every service and sends you to the login once they all answer, which can take about a minute. It is served by GitHub Pages from the repository root. How the QA deploys itself is in [`docs/qa-deploy.md`](docs/qa-deploy.md).

## Local development

```bash
cp .env.example .env

# To start the containers, just run the script below. It brings everything up in the right
# dependency order (database, API, BFF, web) and reloads the code on save. With `--built` it uses the built images.
scripts/dev up

# Build the images and start the whole stack without the script (plain Docker Compose):
docker compose up -d --build --wait
```

This starts PostgreSQL with pgvector, MongoDB, the ML service, the store API, the BFF and the web app (<http://localhost:3000>). Ports, reset, hot reload and troubleshooting are in [`docs/setup.md`](docs/setup.md).
