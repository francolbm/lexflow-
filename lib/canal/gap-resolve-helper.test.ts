import { describe, it, expect } from 'vitest'
import { validateGapResolvePayload, buildGapUpdate } from './gap-resolve-helper'

const err = (r: ReturnType<typeof validateGapResolvePayload>) => (r.ok ? '' : r.error)

describe('validateGapResolvePayload', () => {
  it('aceita ignored sem input', () => {
    expect(validateGapResolvePayload({ action: 'ignored' }).ok).toBe(true)
  })
  it('rejeita adapted sem input', () => {
    const r = validateGapResolvePayload({ action: 'adapted' })
    expect(r.ok).toBe(false)
    expect(err(r)).toMatch(/input obrigatório/i)
  })
  it('rejeita action desconhecida', () => {
    expect(validateGapResolvePayload({ action: 'xxx', input: 'x' }).ok).toBe(false)
  })
  it('rejeita corpo não-objeto', () => {
    expect(validateGapResolvePayload(null).ok).toBe(false)
  })
  it('aceita input até 50_000 chars (acceptsLargeAdvocateInput)', () => {
    expect(validateGapResolvePayload({ action: 'written_free', input: 'x'.repeat(50_000) }).ok).toBe(true)
  })
  it('rejeita input acima de 50_000 chars', () => {
    expect(validateGapResolvePayload({ action: 'written_free', input: 'x'.repeat(50_001) }).ok).toBe(false)
  })
})

describe('buildGapUpdate', () => {
  it('pendingGapRemainsInQueue: ignored só muda advogado_action', () => {
    expect(buildGapUpdate({ action: 'ignored' })).toEqual({ advogado_action: 'ignored', gap_contribution_id: null })
  })
  it('adapted carrega contribId', () => {
    expect(buildGapUpdate({ action: 'adapted', input: 'x' }, 'abc')).toEqual({
      advogado_action: 'adapted',
      gap_contribution_id: 'abc',
    })
  })
})
