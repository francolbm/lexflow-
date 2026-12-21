import { describe, it, expect, vi } from 'vitest'
import { maybeRunCritico } from './produce-integration'

describe('maybeRunCritico', () => {
  it('não chama analisarPeca quando NEXT_PUBLIC_FEATURE_CANAL_LACUNAS != true', async () => {
    const analisarPeca = vi.fn()
    const insert = vi.fn()
    const r = await maybeRunCritico({
      texto: 'qualquer', chunksRetrieved: [], retrievalScores: new Map(),
      demandId: 'd1', organizationId: 'o1',
      flag: 'false',
      deps: { analisar: analisarPeca, insertGaps: insert },
    })
    expect(analisarPeca).not.toHaveBeenCalled()
    expect(insert).not.toHaveBeenCalled()
    expect(r).toEqual({ gapsSaved: 0, flagOn: false })
  })

  it('salva uma linha em trainer_gaps por detecção', async () => {
    const insertCalls: any[] = []
    const r = await maybeRunCritico({
      texto: 'trecho A\n\ntrecho B',
      chunksRetrieved: [{ codigo: 'CPC', numero: '1', score: 0.2 } as any],
      retrievalScores: new Map([['CPC:1', 0.2]]),
      demandId: 'd1', organizationId: 'o1',
      flag: 'true',
      deps: {
        analisar: () => [
          { trechoId: 't0', trecho: 'trecho A', reason: 'low_retrieval', retrievalScores: { 'CPC:1': 0.2 }, confidence: 0.3 },
          { trechoId: 't1', trecho: 'trecho B', reason: 'low_retrieval', retrievalScores: { 'CPC:1': 0.2 }, confidence: 0.3 },
        ],
        insertGaps: (rows) => { insertCalls.push(rows); return Promise.resolve() },
      },
    })
    expect(insertCalls).toHaveLength(1)
    expect(insertCalls[0]).toHaveLength(2)
    expect(insertCalls[0][0]).toMatchObject({ demand_id: 'd1', organization_id: 'o1', advogado_action: 'pending', status: 'open', reason: 'low_retrieval' })
    expect(r.gapsSaved).toBe(2)
  })

  it('não lança quando insert falha — só registra error no retorno', async () => {
    const r = await maybeRunCritico({
      texto: 'x', chunksRetrieved: [], retrievalScores: new Map(),
      demandId: 'd1', organizationId: 'o1', flag: 'true',
      deps: {
        analisar: () => [{ trechoId: 't0', trecho: 'x', reason: 'low_retrieval', retrievalScores: {}, confidence: 0.3 }],
        insertGaps: () => Promise.reject(new Error('db down')),
      },
    })
    expect(r.gapsSaved).toBe(0)
    expect(r.error).toContain('db down')
  })
})
