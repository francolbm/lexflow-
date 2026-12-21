import { describe, it, expect } from 'vitest'
import { validateGapRespondPayload, advogadoActionLabel, buildTrainerResponseUpdate } from './gap-respond-helper'

describe('validateGapRespondPayload', () => {
  it('rejeita corpo inválido e tipos errados', () => {
    expect(validateGapRespondPayload(null).ok).toBe(false)
    expect(validateGapRespondPayload({ trainer_response: 5 }).ok).toBe(false)
  })
  it('rejeita curto (após trim) e longo', () => {
    expect(validateGapRespondPayload({ trainer_response: '   curto   ' }).ok).toBe(false)
    expect(validateGapRespondPayload({ trainer_response: 'a'.repeat(50_001) }).ok).toBe(false)
  })
  it('aceita e devolve trimado', () => {
    const r = validateGapRespondPayload({ trainer_response: '  decisão fundamentada  ' })
    expect(r).toEqual({ ok: true, value: { trainer_response: 'decisão fundamentada' } })
  })
})

describe('advogadoActionLabel', () => {
  it('mapeia ações', () => {
    expect(advogadoActionLabel('pending')).toBe('aguardando advogado')
    expect(advogadoActionLabel(null)).toBe('aguardando advogado')
    expect(advogadoActionLabel('adapted')).toBe('advogado adaptou')
    expect(advogadoActionLabel('written_free')).toBe('advogado escreveu livremente')
    expect(advogadoActionLabel('ignored')).toBe('advogado ignorou')
  })
})

describe('buildTrainerResponseUpdate', () => {
  it('escreve exatamente os 4 campos do schema real', () => {
    const u = buildTrainerResponseUpdate('texto', new Date('2026-12-21T10:00:00Z'))
    expect(u).toEqual({
      trainer_response: 'texto',
      trainer_response_at: '2026-12-21T10:00:00.000Z',
      status: 'answered',
      resolved_at: '2026-12-21T10:00:00.000Z',
    })
  })
})
