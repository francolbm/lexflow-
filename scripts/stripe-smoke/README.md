# Smoke test do Stripe (ponta a ponta)

Roda o fluxo inteiro de assinatura contra um app de verdade, em 7 passos:

1. Cadastro pelo `/api/cadastro` (plano Start) — confere `pendingPayment` (exige `BILLING_REQUIRED=1` no app)
2. Escritório criado, membro `lawyer`, termos aceitos (`accepted_terms_at`), OAB com número e UF; login; demanda **barrada** antes de pagar
3. Assina o Start: o app cria o Checkout (`/api/stripe/checkout`); em TEST o teste assina pela API com o cartão `pm_card_visa`, no mesmo cliente e preço; em LIVE você paga na página do Checkout
4. Webhook `customer.subscription.created` processado → `subscriptions.status = active`
5. Cria um cliente (`/api/clientes`) e abre uma demanda (insert com RLS, como o formulário)
6. Cancela a assinatura no Stripe
7. Webhook `customer.subscription.deleted` processado → `canceled`, `org_has_active_subscription = false` e nova demanda **barrada**

No fim apaga tudo que criou (demanda, cliente, escritório, perfil, usuário; em TEST também o cliente Stripe).
Se algo não sair, o log lista os ids para apagar à mão. `SMOKE_KEEP=1` deixa tudo para inspeção.

## Antes de rodar

- **O Supabase é o de produção** (CLAUDE.md, regra 1). O teste grava e apaga uma conta descartável
  (`smoke-stripe+<id>@example.com`). Por isso exige `SMOKE_AUTORIZO_ESCRITA=sim`.
- O app alvo precisa de `BILLING_REQUIRED=1` e de um webhook do Stripe apontando para ele
  (mesmo modo TEST/LIVE da chave do teste).
- A chave do teste tem que ser da mesma conta e do mesmo modo que a do app. O teste confere:
  se o app criar um Checkout `cs_live_` com o teste em TEST (ou o contrário), para antes de cobrar.
- Chave restrita sugerida (`rk_test_…`), com escrita em Customers, Subscriptions, PaymentMethods e
  Checkout Sessions, e leitura em Events.

## Como rodar (TEST)

```
copy .env.smoke.example .env.smoke.local
```

Preencha o `.env.smoke.local`. Para rodar contra o app local:

```
stripe listen --forward-to localhost:3123/api/stripe/webhook
```

Copie o `whsec_…` que ele mostra para o `STRIPE_WEBHOOK_SECRET` do app local, suba o app (`npm run dev -- -p 3123`) e, em outro terminal:

```
npm run test:smoke
```

Contra o deploy (Stripe em TEST), basta `SMOKE_BASE_URL=https://pennajus.com` — o webhook do painel de teste já aponta para lá.

## Como rodar (LIVE, no dia da virada)

Crie `.env.smoke.live.local` com `SMOKE_MODE=live`, `SMOKE_LIVE_CONFIRM=sim` e a chave `sk_live_`/`rk_live_`, e rode:

```
set SMOKE_ENV_FILE=.env.smoke.live.local
npm run test:smoke
```

No passo 3 o teste mostra o link do Checkout: pague com um cartão real (R$ 197). Ele espera até 10 min,
segue sozinho, cancela e, no fim, lembra de **estornar a cobrança no painel do Stripe** (o teste não estorna).

## Testes offline

`scripts/stripe-smoke/config.test.ts` testa as travas e utilitários e entra no `npx vitest run` normal, sem rede.
O arquivo `stripe-smoke.e2e.ts` só roda pelo `npm run test:smoke`.
