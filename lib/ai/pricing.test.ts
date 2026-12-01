import { describe, it, expect } from 'vitest'
import { AI_PRICING_USD_PER_MILLION, USD_BRL, costFromUsage } from './pricing'

// Preços em USD por milhão de tokens. Sonnet 5 = 3.00 input / 15.00 output.
// USD_BRL = 5.50 (constante — atualiza manualmente; backlog: API de câmbio).

describe('AI_PRICING_USD_PER_MILLION', () => {
  it('conhece claude-sonnet-5 com input=3.00 e output=15.00', () => {
    expect(AI_PRICING_USD_PER_MILLION['claude-sonnet-5']).toEqual({ input: 3.0, output: 15.0 })
  })
})

describe('USD_BRL', () => {
  it('é a constante 5.50 (atualizada manualmente)', () => {
    expect(USD_BRL).toBe(5.5)
  })
})

describe('costFromUsage', () => {
  it('calcula custo em USD e BRL para claude-sonnet-5 com usage simples', () => {
    // 1M input + 1M output = 1*3.00 + 1*15.00 = 18 USD = 9900 centavos USD ; 18 * 5.50 = 99.00 BRL = 9900 centavos BRL
    const r = costFromUsage(
      { input_tokens: 1_000_000, output_tokens: 1_000_000, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      'claude-sonnet-5',
    )
    expect(r.usdCents).toBe(1800)
    expect(r.brlCents).toBe(9900)
    expect(r.modelMatched).toBe('claude-sonnet-5')
  })

  it('inclui cache_creation e cache_read no input conforme política de pricing', () => {
    // 500k input + 300k cache_creation + 200k cache_read = 1M tributável como input
    const r = costFromUsage(
      { input_tokens: 500_000, output_tokens: 0, cache_creation_input_tokens: 300_000, cache_read_input_tokens: 200_000 },
      'claude-sonnet-5',
    )
    expect(r.usdCents).toBe(300) // 1M * 3.00 = 3 USD = 300 centavos
    expect(r.brlCents).toBe(1650) // 3 * 5.50 = 16.50 BRL = 1650 centavos
  })

  it('modelo desconhecido cai em claude-sonnet-5 e sinaliza modelMatched como fallback', () => {
    const r = costFromUsage(
      { input_tokens: 1_000_000, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      'claude-opus-99-vaporware',
    )
    expect(r.usdCents).toBe(300)
    expect(r.modelMatched).toBe('claude-sonnet-5')
  })

  it('usage zerado devolve 0/0 sem NaN', () => {
    const r = costFromUsage(
      { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      'claude-sonnet-5',
    )
    expect(r.usdCents).toBe(0)
    expect(r.brlCents).toBe(0)
    expect(Number.isNaN(r.usdCents)).toBe(false)
    expect(Number.isNaN(r.brlCents)).toBe(false)
  })

  it('converte USD para BRL usando a constante USD_BRL', () => {
    const r = costFromUsage(
      { input_tokens: 2_000_000, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      'claude-sonnet-5',
    )
    // 2M input * 3.00 = 6 USD = 600 centavos USD ; 6 * 5.50 = 33 BRL = 3300 centavos BRL
    expect(r.usdCents).toBe(600)
    expect(r.brlCents).toBe(3300)
    expect(r.brlCents).toBe(Math.round(r.usdCents * USD_BRL))
  })
})
