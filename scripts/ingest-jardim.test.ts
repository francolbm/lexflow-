import { describe, it, expect } from 'vitest'
import { chunksToUpsertRows } from './ingest-jardim'

describe('chunksToUpsertRows', () => {
  it('monta rows com conflito-alvo (codigo, numero) correto', () => {
    const chunk = { codigo: 'CPC', numero: '1', texto: 'x', materia: [], revogado: false, urn: 'u', ementa_lei: 'e', fonte_url: 'f', baixado_em: '2026-12-20' }
    const rows = chunksToUpsertRows([{ chunk, embedding: new Array(1024).fill(0.1), provider: 'voyage' }])
    expect(rows[0]).toMatchObject({ codigo: 'CPC', numero: '1', embedding_provider: 'voyage' })
    expect(JSON.parse(rows[0].embedding as string)).toHaveLength(1024)
  })

  it('Review Focus #2: rejeita embedding com dim ≠ 1024', () => {
    const chunk = { codigo: 'CPC', numero: '1', texto: 'x', materia: [], revogado: false, urn: 'u', ementa_lei: 'e', fonte_url: 'f', baixado_em: '2026-12-20' }
    expect(() => chunksToUpsertRows([{ chunk, embedding: new Array(1536).fill(0), provider: 'openai' }])).toThrow(/dim/i)
  })
})
