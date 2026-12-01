import { describe, it, expect } from 'vitest'
import type { UsageEvent } from './types'
import {
  toKpis, byOrganization, byModel, byOperation, byUser, dailySeries, monthlySeries,
} from './aggregates'

const ev = (over: Partial<UsageEvent> = {}): UsageEvent => ({
  id: 'id-' + Math.random(),
  organization_id: 'org-a',
  user_id: 'user-1',
  action: 'ai_generate_draft',
  entity_id: 'ent-1',
  created_at: '2026-12-01T12:00:00.000Z',
  model: 'claude-sonnet-5',
  usage: { input_tokens: 1000, output_tokens: 500, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
  demand_id: 'demand-1',
  cost_cents: null,
  ...over,
})

describe('toKpis', () => {
  it('soma input+output+cache tokens, converte USD->BRL via USD_BRL', () => {
    const events = [
      ev({ usage: { input_tokens: 1_000_000, output_tokens: 1_000_000, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }),
    ]
    const k = toKpis(events)
    // 1M input + 1M output = 3 + 15 = 18 USD * 5.50 = 99 BRL = 9900 centavos
    expect(k.totalBrlCents).toBe(9900)
    expect(k.totalInputTokens).toBe(1_000_000)
    expect(k.totalOutputTokens).toBe(1_000_000)
    expect(k.pecasGeradas).toBe(1)
    expect(k.averageBrlCentsPerPeca).toBe(9900)
  })

  it('período vazio devolve zeros sem NaN (Review Focus #1)', () => {
    const k = toKpis([])
    expect(k.totalBrlCents).toBe(0)
    expect(k.pecasGeradas).toBe(0)
    expect(k.averageBrlCentsPerPeca).toBe(0)
    expect(Number.isNaN(k.averageBrlCentsPerPeca)).toBe(false)
  })

  it('average por peça quando pecasGeradas=0 devolve 0 (não NaN)', () => {
    const events = [ev({ action: 'ai_read_process' })] // só read, nenhuma "peça"
    const k = toKpis(events)
    expect(k.pecasGeradas).toBe(0)
    expect(k.averageBrlCentsPerPeca).toBe(0)
  })

  it('ignora ai_read_process em pecasGeradas mas soma em custo', () => {
    const events = [
      ev({ action: 'ai_generate_draft' }),
      ev({ action: 'ai_apply_adjustment' }),
      ev({ action: 'ai_read_process' }),
    ]
    const k = toKpis(events)
    expect(k.pecasGeradas).toBe(2)
    expect(k.totalBrlCents).toBeGreaterThan(0) // os 3 somam custo
  })
})

describe('byOrganization', () => {
  it('ordena por brlCents desc e calcula percentOfTotal', () => {
    const events = [
      ev({ organization_id: 'org-a', usage: { input_tokens: 1_000_000, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }),
      ev({ organization_id: 'org-b', usage: { input_tokens: 3_000_000, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }),
    ]
    const rows = byOrganization(events, new Map([['org-a', 'Escritório A'], ['org-b', 'Escritório B']]))
    expect(rows[0].organization_id).toBe('org-b')
    expect(rows[0].percentOfTotal).toBe(75)
    expect(rows[1].percentOfTotal).toBe(25)
  })

  it('organização sem nome no lookup aparece como "Sem nome"', () => {
    const events = [ev({ organization_id: 'org-unknown' })]
    const rows = byOrganization(events, new Map())
    expect(rows[0].displayName).toBe('Sem nome')
  })
})

describe('byUser', () => {
  const lookup = new Map([
    ['u-trainer', { name: 'Gabriel Camata', role: 'jurista_treinador' }],
    ['u-admin', { name: 'Franco Lima', role: 'admin' }],
    ['u-operador', { name: 'Op PennaJus', role: 'operador' }],
    ['u-adv', { name: 'Dra. Maria', role: 'advogado' }],
  ])

  it('rotula role jurista_treinador como "Jurista Treinador"', () => {
    const r = byUser([ev({ user_id: 'u-trainer' })], lookup)
    expect(r[0].display).toBe('Jurista Treinador')
  })
  it('rotula role admin/operador como "Equipe PennaJus"', () => {
    const r = byUser([ev({ user_id: 'u-admin' }), ev({ user_id: 'u-operador' })], lookup)
    expect(r.every((row) => row.display === 'Equipe PennaJus')).toBe(true)
  })
  it('role advogado mostra nome real', () => {
    const r = byUser([ev({ user_id: 'u-adv' })], lookup)
    expect(r[0].display).toBe('Dra. Maria')
  })
  it('user_id null vira display "—" e lastActivity preservado (Review Focus #4)', () => {
    const when = '2026-12-01T18:00:00.000Z'
    const r = byUser([ev({ user_id: null, created_at: when })], lookup)
    expect(r[0].display).toBe('—')
    expect(r[0].lastActivity?.toISOString()).toBe(when)
  })
})

describe('byModel', () => {
  it('agrupa por model e soma tokens', () => {
    const events = [
      ev({ model: 'claude-sonnet-5', usage: { input_tokens: 100, output_tokens: 50, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }),
      ev({ model: 'claude-sonnet-5', usage: { input_tokens: 200, output_tokens: 100, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }),
    ]
    const rows = byModel(events)
    expect(rows).toHaveLength(1)
    expect(rows[0].inputTokens).toBe(300)
    expect(rows[0].outputTokens).toBe(150)
  })
})

describe('byOperation', () => {
  it('conta por action e calcula percent', () => {
    const events = [
      ev({ action: 'ai_generate_draft' }),
      ev({ action: 'ai_generate_draft' }),
      ev({ action: 'ai_apply_adjustment' }),
      ev({ action: 'ai_read_process' }),
    ]
    const rows = byOperation(events)
    const draft = rows.find((r) => r.action === 'ai_generate_draft')!
    expect(draft.count).toBe(2)
    expect(draft.percentOfTotal).toBe(50)
  })
})

describe('dailySeries', () => {
  it('bucketiza por dia em America/Sao_Paulo, não UTC', () => {
    // 12h UTC = 09h SP (mesmo dia)
    const events = [ev({ created_at: '2026-12-01T12:00:00.000Z' })]
    const series = dailySeries(events, new Date('2026-12-01T03:00:00.000Z'), new Date('2026-12-03T03:00:00.000Z'))
    const dec1 = series.find((s) => s.day === '2026-12-01')!
    expect(dec1.count).toBe(1)
  })

  it('evento às 22h UTC de 30/11 cai no dia 30/11 local (não 01/12) (Review Focus #5)', () => {
    // 2026-11-30T22:00:00Z = 2026-11-30T19:00:00-03:00 → dia 30/11 local
    const events = [ev({ created_at: '2026-11-30T22:00:00.000Z' })]
    const series = dailySeries(events, new Date('2026-11-01T03:00:00.000Z'), new Date('2026-12-02T03:00:00.000Z'))
    const nov30 = series.find((s) => s.day === '2026-11-30')!
    const dec1 = series.find((s) => s.day === '2026-12-01')
    expect(nov30.count).toBe(1)
    expect(dec1?.count ?? 0).toBe(0)
  })

  it('evento às 02h UTC de 01/12 cai no dia 30/11 local (Review Focus #5 - virada do dia)', () => {
    // 2026-12-01T02:00:00Z = 2026-11-30T23:00:00-03:00 → dia 30/11 local
    const events = [ev({ created_at: '2026-12-01T02:00:00.000Z' })]
    const series = dailySeries(events, new Date('2026-11-01T03:00:00.000Z'), new Date('2026-12-02T03:00:00.000Z'))
    const nov30 = series.find((s) => s.day === '2026-11-30')!
    expect(nov30.count).toBe(1)
  })

  it('dias sem eventos aparecem com count=0 dentro do range', () => {
    const events = [ev({ created_at: '2026-12-01T12:00:00.000Z' })]
    const series = dailySeries(events, new Date('2026-12-01T03:00:00.000Z'), new Date('2026-12-04T03:00:00.000Z'))
    expect(series.length).toBeGreaterThanOrEqual(3)
    const dec2 = series.find((s) => s.day === '2026-12-02')!
    expect(dec2.count).toBe(0)
    expect(dec2.brlCents).toBe(0)
  })
})

describe('monthlySeries', () => {
  it('bucketiza últimos N meses em America/Sao_Paulo', () => {
    const anchor = new Date('2026-12-15T12:00:00.000Z')
    const events = [
      ev({ created_at: '2026-12-05T12:00:00.000Z' }),
      ev({ created_at: '2026-11-05T12:00:00.000Z' }),
      ev({ created_at: '2026-11-25T12:00:00.000Z' }),
    ]
    const series = monthlySeries(events, anchor, 3)
    expect(series).toHaveLength(3)
    const dec = series.find((m) => m.month === '2026-12')!
    const nov = series.find((m) => m.month === '2026-11')!
    expect(dec.count).toBe(1)
    expect(nov.count).toBe(2)
  })
})

describe('tolerância a legado', () => {
  it('evento com usage zerado conta 1 operação mas soma 0 tokens (Review Focus #2)', () => {
    const events = [ev({ usage: { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } })]
    const k = toKpis(events)
    expect(k.pecasGeradas).toBe(1)
    expect(k.totalInputTokens).toBe(0)
    expect(k.totalBrlCents).toBe(0)
  })

  it('modelo desconhecido cai em fallback do pricing sem travar (Review Focus #3)', () => {
    const events = [ev({ model: 'claude-opus-99-vaporware', usage: { input_tokens: 1_000_000, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } })]
    const k = toKpis(events)
    expect(k.totalBrlCents).toBeGreaterThan(0)
  })
})
