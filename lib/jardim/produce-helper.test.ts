import { describe, it, expect, vi } from 'vitest'
import { maybeRetrieveForProduce } from './produce-helper'

describe('maybeRetrieveForProduce', () => {
  it('Review Focus #5: flag off → não chama retrieve, retorna lookup vazio', async () => {
    const retrieve = vi.fn()
    const out = await maybeRetrieveForProduce(['briefing x', 'notes'], { flag: 'false', retrieve })
    expect(out.block).toBe('')
    expect(out.chunks).toEqual([])
    expect(retrieve).not.toHaveBeenCalled()
  })

  it('flag on → chama retrieve com partes concatenadas (ignora null/vazio)', async () => {
    const retrieve = vi.fn().mockResolvedValue([])
    await maybeRetrieveForProduce(['objetivo o1', null, 'fatos f1', '', 'notas n1'], { flag: 'true', retrieve })
    const q = retrieve.mock.calls[0][0] as string
    expect(q).toContain('o1')
    expect(q).toContain('f1')
    expect(q).toContain('n1')
  })

  it('flag on + só null/vazio → não chama retrieve, retorna lookup vazio', async () => {
    const retrieve = vi.fn()
    const out = await maybeRetrieveForProduce([null, undefined, '', '   '], { flag: 'true', retrieve })
    expect(out.block).toBe('')
    expect(out.chunks).toEqual([])
    expect(retrieve).not.toHaveBeenCalled()
  })

  it('flag on + retrieve lança → retorna lookup vazio (não propaga)', async () => {
    const retrieve = vi.fn().mockRejectedValue(new Error('x'))
    const out = await maybeRetrieveForProduce(['b'], { flag: 'true', retrieve })
    expect(out.block).toBe('')
    expect(out.chunks).toEqual([])
  })

  it('flag on + retrieve retorna chunks → retorna bloco formatado + chunks preservados', async () => {
    const chunk = { codigo: 'CPC', numero: '5', texto: 'x', materia: [], urn: 'u', fonte_url: null, score: 0.9 }
    const retrieve = vi.fn().mockResolvedValue([chunk])
    const out = await maybeRetrieveForProduce(['b'], { flag: 'true', retrieve })
    expect(out.block).toContain('FONTES DO JARDIM MURADO')
    expect(out.block).toContain('CPC Art. 5')
    expect(out.chunks).toEqual([chunk])
  })
})
