// Configuração do smoke test do Stripe. Só funções puras: testadas em config.test.ts,
// que roda no `npx vitest run` normal sem tocar em rede.

export type SmokeMode = 'test' | 'live'

export interface SmokeConfig {
  mode: SmokeMode
  baseUrl: string
  supabaseUrl: string
  supabaseAnonKey: string
  supabaseServiceKey: string
  stripeSecretKey: string
  emailDomain: string
  oabNumber: string
  oabUf: string
  webhookTimeoutMs: number
  livePaymentTimeoutMs: number
  keep: boolean
}

type Env = Record<string, string | undefined>

const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO']

// Lê e valida as variáveis. Junta todos os problemas numa mensagem só, para o
// Franco corrigir o .env de uma vez em vez de um erro por rodada.
export function readSmokeConfig(env: Env): SmokeConfig {
  const errors: string[] = []
  const req = (name: string) => {
    const v = env[name]?.trim()
    if (!v) errors.push(`${name} não definida`)
    return v ?? ''
  }

  const rawMode = (env.SMOKE_MODE ?? '').trim().toLowerCase()
  if (rawMode !== 'test' && rawMode !== 'live') errors.push('SMOKE_MODE deve ser "test" ou "live"')
  const mode = (rawMode === 'live' ? 'live' : 'test') as SmokeMode

  // O banco Supabase é o de produção (CLAUDE.md, regra 1): nada roda sem o aceite explícito do dono.
  if (env.SMOKE_AUTORIZO_ESCRITA !== 'sim') {
    errors.push('SMOKE_AUTORIZO_ESCRITA=sim é obrigatória: o teste cria e apaga dados no Supabase de produção')
  }

  const baseUrl = req('SMOKE_BASE_URL').replace(/\/+$/, '')
  if (baseUrl && !/^https?:\/\//.test(baseUrl)) errors.push('SMOKE_BASE_URL deve começar com http:// ou https://')

  const stripeSecretKey = req('STRIPE_SECRET_KEY')
  if (stripeSecretKey) {
    const keyMode = stripeKeyMode(stripeSecretKey)
    if (!keyMode) errors.push('STRIPE_SECRET_KEY não parece uma chave secreta (sk_ ou rk_)')
    else if (keyMode !== mode) errors.push(`STRIPE_SECRET_KEY é de ${keyMode.toUpperCase()}, mas SMOKE_MODE=${mode}`)
  }

  if (mode === 'live' && env.SMOKE_LIVE_CONFIRM !== 'sim') {
    errors.push('LIVE cobra um cartão de verdade: defina SMOKE_LIVE_CONFIRM=sim para rodar')
  }

  const oabUf = (env.SMOKE_OAB_UF ?? 'SP').trim().toUpperCase()
  if (!UFS.includes(oabUf)) errors.push(`SMOKE_OAB_UF inválida: ${oabUf}`)
  const oabNumber = (env.SMOKE_OAB_NUMBER ?? '999999').replace(/\D/g, '')
  if (!oabNumber) errors.push('SMOKE_OAB_NUMBER deve ter dígitos')

  const config: SmokeConfig = {
    mode,
    baseUrl,
    supabaseUrl: req('NEXT_PUBLIC_SUPABASE_URL'),
    supabaseAnonKey: req('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
    supabaseServiceKey: req('SUPABASE_SERVICE_ROLE_KEY'),
    stripeSecretKey,
    emailDomain: (env.SMOKE_EMAIL_DOMAIN ?? 'example.com').trim(),
    oabNumber,
    oabUf,
    webhookTimeoutMs: seconds(env.SMOKE_WEBHOOK_TIMEOUT_S, 90) * 1000,
    livePaymentTimeoutMs: seconds(env.SMOKE_LIVE_PAY_TIMEOUT_MIN, 10) * 60_000,
    keep: env.SMOKE_KEEP === '1',
  }

  if (errors.length) throw new Error(`Configuração do smoke test incompleta:\n- ${errors.join('\n- ')}`)
  return config
}

function seconds(raw: string | undefined, fallback: number): number {
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

export function stripeKeyMode(key: string): SmokeMode | null {
  const m = /^(sk|rk)_(test|live)_/.exec(key)
  return m ? (m[2] as SmokeMode) : null
}

// O Checkout é criado pela própria aplicação: o prefixo do id diz com qual chave ela roda.
// É a trava que impede um "TEST" de cobrar de verdade quando o app já virou para LIVE.
export function checkoutSessionIdFromUrl(url: string): string | null {
  const m = /\/(cs_(?:test|live)_[A-Za-z0-9]+)/.exec(url)
  return m ? m[1] : null
}

export function checkoutMode(sessionId: string): SmokeMode | null {
  if (sessionId.startsWith('cs_test_')) return 'test'
  if (sessionId.startsWith('cs_live_')) return 'live'
  return null
}

// CPF válido aleatório para o cliente-carteira da demanda (o /api/clientes valida o dígito).
export function gerarCpf(rand: () => number = Math.random): string {
  let base = ''
  do {
    base = Array.from({ length: 9 }, () => Math.floor(rand() * 10)).join('')
  } while (/^(\d)\1+$/.test(base))
  const dv = (digits: string) => {
    let sum = 0
    for (let i = 0; i < digits.length; i++) sum += Number(digits[i]) * (digits.length + 1 - i)
    const r = (sum * 10) % 11
    return r === 10 ? 0 : r
  }
  const d1 = dv(base)
  const d2 = dv(base + d1)
  return `${base}${d1}${d2}`
}

// Parser mínimo de .env (KEY=VALUE, # comentário, aspas opcionais). Sem dependência nova.
export function parseEnvFile(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    const key = line.slice(0, eq).trim().replace(/^export\s+/, '')
    let value = line.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith('\'') && value.endsWith('\''))) {
      value = value.slice(1, -1)
    }
    out[key] = value
  }
  return out
}

export function cookieHeader(jar: Map<string, string>): string {
  return Array.from(jar.entries()).map(([name, value]) => `${name}=${value}`).join('; ')
}

// Espera uma condição ficar verdadeira (webhook chegar, pagamento manual no LIVE).
export async function waitFor<T>(
  label: string,
  check: () => Promise<T | null | undefined | false>,
  { timeoutMs, intervalMs = 2000 }: { timeoutMs: number; intervalMs?: number },
): Promise<T> {
  const start = Date.now()
  let last: unknown = null
  while (Date.now() - start < timeoutMs) {
    try {
      const v = await check()
      if (v) return v
    } catch (err) {
      last = err
    }
    await new Promise(r => setTimeout(r, intervalMs))
  }
  const extra = last instanceof Error ? ` (último erro: ${last.message})` : ''
  throw new Error(`Tempo esgotado esperando: ${label}${extra}`)
}
