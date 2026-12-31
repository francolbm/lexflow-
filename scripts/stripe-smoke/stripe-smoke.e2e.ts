// Smoke test de ponta a ponta do fluxo de assinatura (Stripe) da PennaJus.
// Roda só com `npm run test:smoke` (config própria): o `npx vitest run` normal não pega este arquivo.
// Passo a passo, do cadastro ao corte de acesso. Ver README.md desta pasta antes de rodar.

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import Stripe from 'stripe'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'
import {
  readSmokeConfig, checkoutSessionIdFromUrl, checkoutMode, gerarCpf, cookieHeader, waitFor,
  type SmokeConfig,
} from './config'

const cfg: SmokeConfig = readSmokeConfig(process.env)
const stripe = new Stripe(cfg.stripeSecretKey)
const service: SupabaseClient = createClient(cfg.supabaseUrl, cfg.supabaseServiceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

// Cliente Supabase "do navegador": mesma chave anon e mesmo formato de cookie que o app lê.
const jar = new Map<string, string>()
const asUser = createServerClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
  cookies: {
    getAll: () => Array.from(jar.entries()).map(([name, value]) => ({ name, value })),
    setAll: list => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
  },
})

const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const email = `smoke-stripe+${stamp}@${cfg.emailDomain}`
// Conta descartável criada e apagada pelo próprio teste.
const password = `Smk-${crypto.randomUUID()}`
const fullName = `Smoke Stripe ${stamp}`

const state: {
  userId?: string
  orgId?: string
  customerId?: string
  checkoutSessionId?: string
  priceId?: string
  subscriptionId?: string
  clienteId?: string
  demandId?: string
  startedAt: number
} = { startedAt: Math.floor(Date.now() / 1000) }

const log = (msg: string) => console.log(`[smoke ${cfg.mode}] ${msg}`)

async function api(path: string, init: RequestInit = {}) {
  const res = await fetch(`${cfg.baseUrl}${path}`, {
    ...init,
    redirect: 'manual',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(jar), ...(init.headers ?? {}) },
  })
  const body = await res.json().catch(() => ({}))
  return { status: res.status, body: body as Record<string, any> }
}

async function subscriptionRow() {
  const { data, error } = await service.from('subscriptions')
    .select('plan_code, status, stripe_customer_id, stripe_subscription_id, stripe_price_id')
    .eq('organization_id', state.orgId!).maybeSingle()
  if (error) throw new Error(error.message)
  return data
}

// O evento chegou ao /api/stripe/webhook e foi processado (stripe_events.processed_at)?
async function webhookProcessed(type: string): Promise<string | null> {
  const events = await stripe.events.list({ type, created: { gte: state.startedAt - 60 }, limit: 100 })
  const ev = events.data.find(e => (e.data.object as unknown as { id?: string }).id === state.subscriptionId)
  if (!ev) return null
  const { data } = await service.from('stripe_events').select('processed_at').eq('id', ev.id).maybeSingle()
  return data?.processed_at ? ev.id : null
}

// Abre a demanda como o NovaDemandaForm faz hoje: insert direto, barrado pela RLS
// (org_has_active_subscription) e pelo trigger de cota. Se a criação passar a ser por
// POST /api/demandas (Pedido 1, bloqueio sem OAB), trocar só esta função.
async function abrirDemanda(title: string) {
  return asUser.from('demands').insert({
    organization_id: state.orgId,
    created_by: state.userId,
    cliente_id: state.clienteId ?? null,
    title,
    demand_type: 'petition',
    area_of_law: 'civel_contencioso',
    urgency: 'low',
    objective: 'Smoke test automático do fluxo de assinatura. Pode apagar.',
    facts: 'Demanda criada pelo teste scripts/stripe-smoke; não é de cliente real.',
    strategic_notes: null,
    status: 'received',
  }).select('id').single()
}

// Interrompe os passos seguintes quando um falha: cada um depende do anterior.
let broken = false
function step(name: string, fn: () => Promise<void>, timeout = 60_000) {
  it(name, async ctx => {
    if (broken) return ctx.skip()
    try {
      await fn()
    } catch (err) {
      broken = true
      throw err
    }
  }, timeout)
}

describe(`Stripe smoke (${cfg.mode.toUpperCase()}) contra ${cfg.baseUrl}`, () => {
  beforeAll(() => log(`conta de teste: ${email}`))

  step('1. cadastro pelo /api/cadastro (plano Start)', async () => {
    const { status, body } = await api('/api/cadastro', {
      method: 'POST',
      body: JSON.stringify({ email, password, fullName, oabNumber: cfg.oabNumber, oabUf: cfg.oabUf, planType: 'start' }),
    })
    expect(status, JSON.stringify(body)).toBe(200)
    expect(body.success).toBe(true)
    // Com BILLING_REQUIRED desligado a assinatura já nasce ativa e o resto do teste não prova nada.
    expect(body.pendingPayment, 'o app precisa estar com BILLING_REQUIRED=1').toBe(true)
    state.userId = body.userId
    log(`usuário ${state.userId}`)
  })

  step('2. escritório criado, termos aceitos, OAB completa e login', async () => {
    const { data: org, error } = await service.from('organizations')
      .select('id').eq('owner_user_id', state.userId!).single()
    expect(error).toBeNull()
    state.orgId = org!.id
    log(`escritório ${state.orgId}`)

    const sub = await subscriptionRow()
    expect(sub?.plan_code).toBe('start')
    expect(sub?.status).toBe('incomplete')

    const { data: member } = await service.from('organization_members')
      .select('role, status').eq('organization_id', state.orgId!).eq('user_id', state.userId!).single()
    expect(member).toMatchObject({ role: 'lawyer', status: 'active' })

    // O /cadastro grava accepted_terms_at; sem ele os layouts mandam para /aceitar-termos.
    const { data: profile } = await service.from('profiles')
      .select('accepted_terms_at, oab_number, oab_uf').eq('id', state.userId!).single()
    expect(profile?.accepted_terms_at, 'cadastro não registrou o aceite dos termos').toBeTruthy()
    expect(profile?.oab_number).toBe(cfg.oabNumber)
    // O /cadastro não pede a UF da OAB e o Perfil não deixa editar: completa aqui
    // para o bloqueio de demanda sem OAB (Pedido 1) não barrar o teste.
    if (!profile?.oab_uf) {
      const { error: upErr } = await service.from('profiles').update({ oab_uf: cfg.oabUf }).eq('id', state.userId!)
      expect(upErr).toBeNull()
    }

    const { error: loginErr } = await asUser.auth.signInWithPassword({ email, password })
    expect(loginErr).toBeNull()
    expect(jar.size, 'login não gerou o cookie de sessão').toBeGreaterThan(0)

    // Sem assinatura ativa, a RLS barra a demanda
    const blocked = await abrirDemanda('Smoke: antes de pagar (deve falhar)')
    expect(blocked.error?.code).toBe('42501')
  })

  step('3. assina o plano Start', async () => {
    const { status, body } = await api('/api/stripe/checkout', { method: 'POST', body: '{}' })
    expect(status, JSON.stringify(body)).toBe(200)
    const sessionId = checkoutSessionIdFromUrl(body.url ?? '')
    expect(sessionId, `URL do Checkout inesperada: ${body.url}`).toBeTruthy()
    state.checkoutSessionId = sessionId!

    // Trava: o app tem que estar no mesmo modo que o teste
    const appMode = checkoutMode(sessionId!)
    if (appMode !== cfg.mode) {
      await stripe.checkout.sessions.expire(sessionId!).catch(() => {})
      throw new Error(`O app criou um Checkout de ${appMode?.toUpperCase()}, mas o teste está em ${cfg.mode.toUpperCase()}. Parei antes de cobrar.`)
    }

    const items = await stripe.checkout.sessions.listLineItems(sessionId!)
    state.priceId = items.data[0]?.price?.id
    expect(state.priceId).toBeTruthy()

    const sub = await subscriptionRow()
    state.customerId = sub?.stripe_customer_id ?? undefined
    expect(state.customerId, 'checkout não gravou o stripe_customer_id').toBeTruthy()

    if (cfg.mode === 'test') {
      // Em vez de preencher a página do Checkout, assina pela API com o cartão de teste,
      // no mesmo cliente e preço que o app escolheu. O webhook é o mesmo.
      await stripe.checkout.sessions.expire(sessionId!).catch(() => {})
      const pm = await stripe.paymentMethods.attach('pm_card_visa', { customer: state.customerId! })
      const created = await stripe.subscriptions.create({
        customer: state.customerId!,
        items: [{ price: state.priceId! }],
        default_payment_method: pm.id,
        metadata: { organization_id: state.orgId!, smoke_test: 'stripe-smoke' },
        payment_behavior: 'error_if_incomplete',
      })
      state.subscriptionId = created.id
    } else {
      // LIVE: o pagamento é de verdade e quem paga é o Franco, na página do Stripe.
      log(`Abra e pague no navegador (cartão real, plano Start): ${body.url}`)
      log(`Aguardando até ${cfg.livePaymentTimeoutMs / 60_000} min...`)
      const done = await waitFor('pagamento do Checkout no LIVE', async () => {
        const s = await stripe.checkout.sessions.retrieve(sessionId!)
        return s.status === 'complete' && s.subscription ? s : null
      }, { timeoutMs: cfg.livePaymentTimeoutMs, intervalMs: 5000 })
      state.subscriptionId = typeof done.subscription === 'string' ? done.subscription : done.subscription!.id
    }
    log(`assinatura ${state.subscriptionId}`)
  }, cfg.mode === 'live' ? cfg.livePaymentTimeoutMs + 60_000 : 60_000)

  step('4. webhook customer.subscription.created deixa a assinatura "active"', async () => {
    const row = await waitFor('subscriptions.status = active', async () => {
      const r = await subscriptionRow()
      return r?.status === 'active' && r.stripe_subscription_id === state.subscriptionId ? r : null
    }, { timeoutMs: cfg.webhookTimeoutMs })
    expect(row.plan_code).toBe('start')
    expect(row.stripe_price_id).toBe(state.priceId)
    const evId = await waitFor('customer.subscription.created processado no webhook',
      () => webhookProcessed('customer.subscription.created'), { timeoutMs: cfg.webhookTimeoutMs })
    log(`evento ${evId} processado`)
  }, cfg.webhookTimeoutMs * 2 + 10_000)

  step('5. abre uma demanda', async () => {
    const { status, body } = await api('/api/clientes', {
      method: 'POST',
      body: JSON.stringify({ tipoPessoa: 'PF', nome: `Cliente Smoke ${stamp}`, cpfOuCnpj: gerarCpf() }),
    })
    expect(status, JSON.stringify(body)).toBe(201)
    state.clienteId = body.id

    const { data, error } = await abrirDemanda(`Smoke: demanda ${stamp}`)
    expect(error, JSON.stringify(error)).toBeNull()
    state.demandId = data!.id
    log(`demanda ${state.demandId}`)
  })

  step('6. cancela a assinatura', async () => {
    const canceled = await stripe.subscriptions.cancel(state.subscriptionId!)
    expect(canceled.status).toBe('canceled')
  })

  step('7. webhook customer.subscription.deleted corta o acesso', async () => {
    await waitFor('subscriptions.status = canceled', async () => {
      const r = await subscriptionRow()
      return r?.status === 'canceled' ? r : null
    }, { timeoutMs: cfg.webhookTimeoutMs })
    await waitFor('customer.subscription.deleted processado no webhook',
      () => webhookProcessed('customer.subscription.deleted'), { timeoutMs: cfg.webhookTimeoutMs })

    const { data: active } = await asUser.rpc('org_has_active_subscription', { org: state.orgId })
    expect(active).toBe(false)
    const blocked = await abrirDemanda('Smoke: depois de cancelar (deve falhar)')
    expect(blocked.error?.code).toBe('42501')
  }, cfg.webhookTimeoutMs * 2 + 10_000)

  afterAll(async () => {
    const ids = JSON.stringify({ email, ...state }, null, 2)
    if (cfg.keep) {
      log(`SMOKE_KEEP=1: nada foi apagado.\n${ids}`)
      return
    }
    const problems: string[] = []
    const must = async (label: string, run: () => PromiseLike<{ error: { message: string } | null }>) => {
      try {
        const { error } = await run()
        if (error) problems.push(`${label}: ${error.message}`)
      } catch (err) {
        problems.push(`${label}: ${(err as Error).message}`)
      }
    }

    // Assinatura que ficou ativa porque um passo falhou no meio: cancela para não seguir cobrando.
    if (state.subscriptionId) {
      const s = await stripe.subscriptions.retrieve(state.subscriptionId).catch(() => null)
      if (s && s.status !== 'canceled') await stripe.subscriptions.cancel(s.id).catch(e => problems.push(`cancelar ${s.id}: ${e.message}`))
    }
    if (state.checkoutSessionId && cfg.mode === 'test') {
      await stripe.checkout.sessions.expire(state.checkoutSessionId).catch(() => {})
    }

    // Ordem respeitando organizations_owner_user_id_fkey (sem cascade): a org tem que sair
    // antes de profiles, e profiles antes de auth.users. subscriptions e organization_members
    // saem antes da org para o cascade da org não disparar o trigger trg_ensure_org_has_lawyer
    // de forma encadeada (o trigger ainda pode barrar o delete da última membership
    // lawyer+active; se barrar, o log abaixo instrui a apagar à mão).
    if (state.orgId) {
      await must('demand_files', () => service.from('demand_files').delete().eq('organization_id', state.orgId!))
      await must('demands', () => service.from('demands').delete().eq('organization_id', state.orgId!))
      await must('clients', () => service.from('clients').delete().eq('organization_id', state.orgId!))
      await must('subscriptions', () => service.from('subscriptions').delete().eq('organization_id', state.orgId!))
      await must('organization_members', () => service.from('organization_members').delete().eq('organization_id', state.orgId!))
      await must('organizations', () => service.from('organizations').delete().eq('id', state.orgId!))
    }
    if (state.userId) {
      await must('profiles', () => service.from('profiles').delete().eq('id', state.userId!))
      try {
        const { error } = await service.auth.admin.deleteUser(state.userId)
        if (error) problems.push(`auth.users: ${error.message}`)
      } catch (err) {
        problems.push(`auth.users: ${(err as Error).message}`)
      }
    }
    // Cliente Stripe de teste some junto. No LIVE fica, para o estorno manual no painel.
    if (state.customerId && cfg.mode === 'test') {
      await stripe.customers.del(state.customerId).catch(e => problems.push(`stripe customer: ${e.message}`))
    }

    if (problems.length) log(`limpeza incompleta, apagar à mão:\n- ${problems.join('\n- ')}\n${ids}`)
    else log('limpeza concluída')
    if (cfg.mode === 'live' && state.subscriptionId) {
      log(`LIVE: estorne a cobrança do cliente ${state.customerId} no painel do Stripe.`)
    }
  }, 60_000)
})
