import { describe, it, expect, vi } from 'vitest'
import { maybeRetrieveForProduce } from './produce-helper'

describe('maybeRetrieveForProduce', () => {
  it('Review Focus #5: flag off → não chama retrieve, retorna string vazia', async () => {
    const retrieve = vi.fn()
    const out = await maybeRetrieveForProduce('briefing x', 'notes', { flag: 'false', retrieve })
    expect(out).toBe('')
    expect(retrieve).not.toHaveBeenCalled()
  })

  it('flag on → chama retrieve com briefing+notes concatenados', async () => {
    const retrieve = vi.fn().mockResolvedValue([])
    await maybeRetrieveForProduce('b1', 'n1', { flag: 'true', retrieve })
    expect(retrieve).toHaveBeenCalledWith(expect.stringContaining('b1'), expect.anything())
    expect(retrieve).toHaveBeenCalledWith(expect.stringContaining('n1'), expect.anything())
  })

  it('flag on + retrieve lança → retorna string vazia (não propaga)', async () => {
    const retrieve = vi.fn().mockRejectedValue(new Error('x'))
    const out = await maybeRetrieveForProduce('b', 'n', { flag: 'true', retrieve })
    expect(out).toBe('')
  })

  it('flag on + retrieve retorna chunks → retorna bloco formatado', async () => {
    const retrieve = vi.fn().mockResolvedValue([{ codigo: 'CPC', numero: '5', texto: 'x', materia: [], urn: 'u', fonte_url: null, score: 0.9 }])
    const out = await maybeRetrieveForProduce('b', 'n', { flag: 'true', retrieve })
    expect(out).toContain('FONTES DO JARDIM MURADO')
    expect(out).toContain('CPC Art. 5')
  })
})
