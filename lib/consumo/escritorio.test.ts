import { describe, it, expect } from 'vitest'
import type { UsageEvent } from './types'
import { summarizeEscritorio } from './escritorio'

const ev = (over: Partial<UsageEvent> = {}): UsageEvent => ({
  id: 'id-' + Math.random(),
  organization_id: 'org-a',
  user_id: 'user-1',
  action: 'ai_generate_draft',
  entity_id: 'ent-1',
  created_at: '2026-12-01T12:00:00.000Z',
  model: 'claude-sonnet-5',
  usage: { input_tokens: 1000, output_tokens: 500, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
  demand_id: 'd1',
  cost_cents: null,
  ...over,
})

describe('summarizeEscritorio', () => {
  it('conta demandas distintas (via demand_id) com pelo menos 1 ai_generate_draft', () => {
    const r = summarizeEscritorio([
      ev({ demand_id: 'd1', action: 'ai_generate_draft' }),
      ev({ demand_id: 'd1', action: 'ai_apply_adjustment' }),
      ev({ demand_id: 'd2', action: 'ai_generate_draft' }),
    ])
    expect(r.demandasNoMes).toBe(2)
  })

  it('pecasComAjuste conta demand_ids que tiveram ao menos 1 ai_apply_adjustment', () => {
    const r = summarizeEscritorio([
      ev({ demand_id: 'd1', action: 'ai_generate_draft' }),
      ev({ demand_id: 'd1', action: 'ai_apply_adjustment' }),
      ev({ demand_id: 'd1', action: 'ai_apply_adjustment' }), // 2 ajustes na mesma demanda
      ev({ demand_id: 'd2', action: 'ai_generate_draft' }),   // sem ajuste
    ])
    expect(r.pecasComAjuste).toBe(1)
    expect(r.percentComAjuste).toBe(50)
  })

  it('ajustesMediosPorPeca divide total de ajustes pelo total de demandas', () => {
    const r = summarizeEscritorio([
      ev({ demand_id: 'd1', action: 'ai_generate_draft' }),
      ev({ demand_id: 'd1', action: 'ai_apply_adjustment' }),
      ev({ demand_id: 'd1', action: 'ai_apply_adjustment' }),
      ev({ demand_id: 'd2', action: 'ai_generate_draft' }),
    ])
    // 2 ajustes / 2 demandas = 1.0
    expect(r.ajustesMediosPorPeca).toBe(1)
  })

  it('período vazio não gera NaN', () => {
    const r = summarizeEscritorio([])
    expect(r.demandasNoMes).toBe(0)
    expect(r.pecasComAjuste).toBe(0)
    expect(r.percentComAjuste).toBe(0)
    expect(r.ajustesMediosPorPeca).toBe(0)
    expect(Number.isNaN(r.percentComAjuste)).toBe(false)
  })

  it('ignora eventos sem demand_id (ex: ai_read_process sem associação)', () => {
    const r = summarizeEscritorio([
      ev({ demand_id: null, action: 'ai_read_process' }),
      ev({ demand_id: 'd1', action: 'ai_generate_draft' }),
    ])
    expect(r.demandasNoMes).toBe(1)
  })
})
