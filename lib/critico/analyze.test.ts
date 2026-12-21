import { describe, it, expect } from 'vitest'
import { analisarPeca } from './analyze'

describe('analisarPeca', () => {
  it('marca trecho quando todos os chunks estão abaixo do limiar', () => {
    const trechos = [{ id: 't0', texto: 'alegação não ancorada', startOffset: 0, endOffset: 21 }]
    const chunks = [{ id: 'c1', codigo: 'CPC', numero: '239', score: 0.30, texto: '...', urn: '...', fonte_url: '...' } as any]
    const scores = new Map([['c1', 0.30]])
    const r = analisarPeca({ trechos, chunksRetrieved: chunks, retrievalScores: scores })
    expect(r).toHaveLength(1)
    expect(r[0].reason).toBe('low_retrieval')
    expect(r[0].trechoId).toBe('t0')
  })

  it('marca trecho que cita artigo não presente em nenhum chunk', () => {
    const trechos = [{ id: 't0', texto: 'Nos termos do art. 239 do CPC...', startOffset: 0, endOffset: 32 }]
    const chunks = [{ id: 'c1', codigo: 'CC', numero: '186', score: 0.60, texto: '...' } as any]
    const scores = new Map([['c1', 0.60]])
    const r = analisarPeca({ trechos, chunksRetrieved: chunks, retrievalScores: scores })
    expect(r[0].reason).toBe('no_anchor')
  })

  it('extrai Art. maiúsculo e detecta no_anchor quando artigo não está nos chunks', () => {
    const trechos = [{ id: 't0', texto: 'Art. 239 CPC autoriza o pedido.', startOffset: 0, endOffset: 30 }]
    const chunks = [{ codigo: 'CC', numero: '186', score: 0.60, texto: '...' } as any]
    const scores = new Map([['CC:186', 0.60]])
    const r = analisarPeca({ trechos, chunksRetrieved: chunks, retrievalScores: scores })
    expect(r).toHaveLength(1)
    expect(r[0].reason).toBe('no_anchor')
  })

  it('não marca peça inteira como lacuna quando não há chunks', () => {
    const trechos = [
      { id: 't0', texto: 'trecho A', startOffset: 0, endOffset: 8 },
      { id: 't1', texto: 'trecho B', startOffset: 10, endOffset: 18 },
    ]
    const r = analisarPeca({ trechos, chunksRetrieved: [], retrievalScores: new Map() })
    expect(r).toHaveLength(0)  // graciosamente devolve zero, não marca tudo
  })

  it('respeita lowRetrievalThreshold customizado', () => {
    const trechos = [{ id: 't0', texto: 'x', startOffset: 0, endOffset: 1 }]
    const chunks = [{ id: 'c1', codigo: 'CC', numero: '1', score: 0.50, texto: '...' } as any]
    const scores = new Map([['c1', 0.50]])
    const r = analisarPeca({ trechos, chunksRetrieved: chunks, retrievalScores: scores, lowRetrievalThreshold: 0.40 })
    expect(r).toHaveLength(0)  // 0.50 > 0.40 → não é lacuna
  })
})
