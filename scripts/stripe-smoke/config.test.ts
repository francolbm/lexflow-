import { describe, it, expect } from 'vitest'
import {
  readSmokeConfig, stripeKeyMode, checkoutSessionIdFromUrl, checkoutMode,
  gerarCpf, parseEnvFile, cookieHeader, waitFor,
} from './config'
import { isValidCpf } from '@/lib/br-format'

const base = {
  SMOKE_MODE: 'test',
  SMOKE_AUTORIZO_ESCRITA: 'sim',
  SMOKE_BASE_URL: 'http://localhost:3123/',
  NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  STRIPE_SECRET_KEY: 'sk_test_abc',
}

describe('readSmokeConfig', () => {
  it('config mínima de TEST passa e aplica os padrões', () => {
    const c = readSmokeConfig(base)
    expect(c.mode).toBe('test')
    expect(c.baseUrl).toBe('http://localhost:3123')
    expect(c.oabUf).toBe('SP')
    expect(c.webhookTimeoutMs).toBe(90_000)
    expect(c.keep).toBe(false)
  })

  it('sem SMOKE_AUTORIZO_ESCRITA não roda', () => {
    expect(() => readSmokeConfig({ ...base, SMOKE_AUTORIZO_ESCRITA: undefined })).toThrow(/SMOKE_AUTORIZO_ESCRITA/)
  })

  it('chave LIVE com SMOKE_MODE=test é recusada', () => {
    expect(() => readSmokeConfig({ ...base, STRIPE_SECRET_KEY: 'sk_live_abc' })).toThrow(/é de LIVE/)
  })

  it('LIVE exige SMOKE_LIVE_CONFIRM=sim', () => {
    const live = { ...base, SMOKE_MODE: 'live', STRIPE_SECRET_KEY: 'rk_live_abc' }
    expect(() => readSmokeConfig(live)).toThrow(/SMOKE_LIVE_CONFIRM/)
    expect(readSmokeConfig({ ...live, SMOKE_LIVE_CONFIRM: 'sim' }).mode).toBe('live')
  })

  it('junta todos os erros numa mensagem', () => {
    try {
      readSmokeConfig({})
      throw new Error('deveria falhar')
    } catch (err) {
      const msg = (err as Error).message
      expect(msg).toMatch(/SMOKE_MODE/)
      expect(msg).toMatch(/SMOKE_BASE_URL/)
      expect(msg).toMatch(/STRIPE_SECRET_KEY/)
    }
  })

  it('UF da OAB inválida é recusada', () => {
    expect(() => readSmokeConfig({ ...base, SMOKE_OAB_UF: 'XX' })).toThrow(/SMOKE_OAB_UF/)
  })
})

describe('chaves e Checkout', () => {
  it('stripeKeyMode', () => {
    expect(stripeKeyMode('sk_test_1')).toBe('test')
    expect(stripeKeyMode('rk_live_1')).toBe('live')
    expect(stripeKeyMode('pk_test_1')).toBeNull()
  })

  it('tira o id da sessão da URL do Checkout', () => {
    const url = 'https://checkout.stripe.com/c/pay/cs_test_a1B2c3#fidkdWxOYHwnPyd1blpxYHZxWjA0'
    expect(checkoutSessionIdFromUrl(url)).toBe('cs_test_a1B2c3')
    expect(checkoutSessionIdFromUrl('https://exemplo.com')).toBeNull()
    expect(checkoutMode('cs_live_x')).toBe('live')
    expect(checkoutMode('cs_test_x')).toBe('test')
  })
})

describe('utilitários', () => {
  it('gerarCpf gera CPF válido', () => {
    for (let i = 0; i < 50; i++) expect(isValidCpf(gerarCpf())).toBe(true)
  })

  it('parseEnvFile', () => {
    const env = parseEnvFile('# comentário\nA=1\nexport B="dois"\nC=\'três\'\n\nINVALIDA\n')
    expect(env).toEqual({ A: '1', B: 'dois', C: 'três' })
  })

  it('cookieHeader', () => {
    expect(cookieHeader(new Map([['a', '1'], ['b', 'base64-x']]))).toBe('a=1; b=base64-x')
  })

  it('waitFor devolve o valor ou estoura o tempo', async () => {
    let n = 0
    await expect(waitFor('n>=2', async () => (++n >= 2 ? n : null), { timeoutMs: 1000, intervalMs: 5 })).resolves.toBe(2)
    await expect(waitFor('nunca', async () => null, { timeoutMs: 30, intervalMs: 5 })).rejects.toThrow(/nunca/)
  })
})
