import { describe, it, expect, vi } from 'vitest'
import { retrieveLegislacao } from './retrieve'

describe('retrieveLegislacao', () => {
  it('retorna top-K chunks ordenados por score (golden path)', async () => {
    const embedImpl = vi.fn().mockResolvedValue({ embedding: new Array(1024).fill(0.01), provider: 'voyage', ms: 50 })
    const supabase = { rpc: vi.fn().mockResolvedValue({ data: [{ codigo: 'CPC', numero: '5', texto: 'boa-fé', materia: [], urn: 'u', fonte_url: 'f', score: 0.9 }], error: null }) }
    const r = await retrieveLegislacao('boa-fé', { topK: 3, supabase: supabase as any, embedImpl: embedImpl as any })
    expect(r).toHaveLength(1)
    expect(r[0].codigo).toBe('CPC')
    expect(supabase.rpc).toHaveBeenCalledWith('match_knowledge_chunks', expect.objectContaining({ match_count: 3 }))
  })

  it('Review Focus #3: query vazia não chama API nem SQL', async () => {
    const embedImpl = vi.fn()
    const supabase = { rpc: vi.fn() }
    const r = await retrieveLegislacao('   ', { supabase: supabase as any, embedImpl: embedImpl as any })
    expect(r).toEqual([])
    expect(embedImpl).not.toHaveBeenCalled()
    expect(supabase.rpc).not.toHaveBeenCalled()
  })

  it('Review Focus #1: falha de embed retorna [] (não propaga)', async () => {
    const embedImpl = vi.fn().mockRejectedValue(new Error('voyage 500'))
    const supabase = { rpc: vi.fn() }
    const r = await retrieveLegislacao('x', { supabase: supabase as any, embedImpl: embedImpl as any })
    expect(r).toEqual([])
    expect(supabase.rpc).not.toHaveBeenCalled()
  })

  it('Review Focus #1: falha de RPC retorna [] (não propaga)', async () => {
    const embedImpl = vi.fn().mockResolvedValue({ embedding: new Array(1024).fill(0), provider: 'voyage', ms: 10 })
    const supabase = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'db down' } }) }
    const r = await retrieveLegislacao('x', { supabase: supabase as any, embedImpl: embedImpl as any })
    expect(r).toEqual([])
  })

  it('Review Focus #1: rpc que rejeita (não só retorna error) retorna []', async () => {
    const embedImpl = vi.fn().mockResolvedValue({ embedding: new Array(1024).fill(0), provider: 'voyage', ms: 10 })
    const supabase = { rpc: vi.fn().mockRejectedValue(new Error('network down')) }
    const r = await retrieveLegislacao('x', { supabase: supabase as any, embedImpl: embedImpl as any })
    expect(r).toEqual([])
  })

  it('data não-array retorna []', async () => {
    const embedImpl = vi.fn().mockResolvedValue({ embedding: new Array(1024).fill(0), provider: 'voyage', ms: 10 })
    const supabase = { rpc: vi.fn().mockResolvedValue({ data: 'not an array', error: null }) }
    const r = await retrieveLegislacao('x', { supabase: supabase as any, embedImpl: embedImpl as any })
    expect(r).toEqual([])
  })

  it('onError é chamado quando embed falha', async () => {
    const embedImpl = vi.fn().mockRejectedValue(new Error('voyage 500'))
    const onError = vi.fn()
    await retrieveLegislacao('x', { embedImpl: embedImpl as any, supabase: {} as any, onError })
    expect(onError).toHaveBeenCalledWith('embed', expect.any(Error))
  })

  it('onError é chamado quando rpc retorna error', async () => {
    const embedImpl = vi.fn().mockResolvedValue({ embedding: new Array(1024).fill(0), provider: 'voyage', ms: 10 })
    const supabase = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'db down' } }) }
    const onError = vi.fn()
    await retrieveLegislacao('x', { supabase: supabase as any, embedImpl: embedImpl as any, onError })
    expect(onError).toHaveBeenCalledWith('rpc', expect.anything())
  })

  it('onError é chamado APENAS UMA VEZ se callback do usuário lança', async () => {
    const embedImpl = vi.fn().mockResolvedValue({ embedding: new Array(1024).fill(0), provider: 'voyage', ms: 10 })
    const supabase = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'x' } }) }
    const onError = vi.fn().mockImplementation(() => { throw new Error('user cb exploded') })
    const r = await retrieveLegislacao('x', { supabase: supabase as any, embedImpl: embedImpl as any, onError })
    expect(r).toEqual([])
    expect(onError).toHaveBeenCalledTimes(1)
  })

  it('aplica codigosFilter na RPC', async () => {
    const embedImpl = vi.fn().mockResolvedValue({ embedding: new Array(1024).fill(0), provider: 'voyage', ms: 10 })
    const supabase = { rpc: vi.fn().mockResolvedValue({ data: [], error: null }) }
    await retrieveLegislacao('x', { codigosFilter: ['CF', 'CPC'], supabase: supabase as any, embedImpl: embedImpl as any })
    expect(supabase.rpc).toHaveBeenCalledWith('match_knowledge_chunks', expect.objectContaining({ codigos_filter: ['CF', 'CPC'] }))
  })
})
