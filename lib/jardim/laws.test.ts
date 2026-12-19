import { describe, it, expect } from 'vitest'
import { LAWS_FASE_0 } from './laws'

describe('LAWS_FASE_0', () => {
  it('tem 10 corpos legais (9 corpos + ADCT separado) com codigos canônicos', () => {
    const codigos = LAWS_FASE_0.map(l => l.codigo).sort()
    expect(codigos).toEqual(['ADCT', 'CC', 'CDC', 'CF', 'CLT', 'CPC', 'ECA', 'LBI', 'LINDB', 'LLOC'])
  })

  it('CF e ADCT apontam para o MESMO arquivo (split feito no ingest)', () => {
    const cf = LAWS_FASE_0.find(l => l.codigo === 'CF')!
    const adct = LAWS_FASE_0.find(l => l.codigo === 'ADCT')!
    expect(cf.githubPath).toBe(adct.githubPath)
  })

  it('cada lei tem rawUrlOf que injeta sha no permalink do GitHub', () => {
    const cpc = LAWS_FASE_0.find(l => l.codigo === 'CPC')!
    const url = cpc.rawUrlOf('abc123')
    expect(url).toContain('abc123')
    expect(url).toContain('lei-13105-2015-03-16.md')
    expect(url).toMatch(/^https:\/\/raw\.githubusercontent\.com\/ctresb\/leis\/abc123\//)
  })

  it('CF aponta para constituicao.md na raiz do repo', () => {
    const cf = LAWS_FASE_0.find(l => l.codigo === 'CF')!
    expect(cf.githubPath).toBe('constituicao.md')
  })
})
