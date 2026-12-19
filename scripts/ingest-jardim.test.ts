import { describe, it, expect } from 'vitest'
import { chunksToUpsertRows, splitConstitutionMarkdown } from './ingest-jardim'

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

  it('splitConstitutionMarkdown separa CF de ADCT no header canônico', () => {
    const md = `# Constituição\n\n**Art. 1º** cf-art-1\n\n**Art. 2º** cf-art-2\n\n# ATO DAS DISPOSIÇÕES CONSTITUCIONAIS TRANSITÓRIAS\n\n**Art. 1º** adct-art-1\n`
    const { cf, adct } = splitConstitutionMarkdown(md)
    expect(cf).toContain('cf-art-1')
    expect(cf).toContain('cf-art-2')
    expect(cf).not.toContain('adct-art-1')
    expect(adct).toContain('adct-art-1')
    expect(adct).not.toContain('cf-art-1')
  })

  it('splitConstitutionMarkdown lança se o header ADCT não estiver presente', () => {
    expect(() => splitConstitutionMarkdown('# Sem ADCT\n\n**Art. 1º** x')).toThrow(/ADCT|TRANSIT/i)
  })

  it('deduplica (codigo, numero) dentro do mesmo batch pra não quebrar ON CONFLICT', () => {
    const chunkA = { codigo: 'CF', numero: '5', texto: 'primeira', materia: [], revogado: false, urn: 'u1', ementa_lei: 'e', fonte_url: 'f', baixado_em: '2026-12-20' }
    const chunkB = { codigo: 'CF', numero: '5', texto: 'segunda', materia: [], revogado: false, urn: 'u2', ementa_lei: 'e', fonte_url: 'f', baixado_em: '2026-12-20' }
    const rows = chunksToUpsertRows([
      { chunk: chunkA, embedding: new Array(1024).fill(0.1), provider: 'voyage' },
      { chunk: chunkB, embedding: new Array(1024).fill(0.2), provider: 'voyage' },
    ])
    expect(rows).toHaveLength(1)
    expect(rows[0].texto).toBe('primeira')
  })
})
