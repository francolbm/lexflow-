import { describe, it, expect } from 'vitest'
import { parseAiOutput, parseOrFallback, parseByFormatVersion } from './document-tags'

describe('parseAiOutput', () => {
  it('extrai documento e notas quando ambas as tags vêm', () => {
    const r = parseAiOutput('<documento>Corpo da peça.</documento>\n<notas_ao_advogado>Dúvida 1.</notas_ao_advogado>')
    expect(r.documento).toBe('Corpo da peça.')
    expect(r.notas).toBe('Dúvida 1.')
    expect(r.pendentes).toBe(0)
    expect(r.rawHadTags).toBe(true)
  })

  it('retorna documento nulo quando a tag <documento> falta', () => {
    const r = parseAiOutput('Texto corrido sem tags.')
    expect(r.documento).toBeNull()
    expect(r.notas).toBeNull()
    expect(r.rawHadTags).toBe(false)
  })

  it('conta [PENDENTE: dentro do documento', () => {
    const r = parseAiOutput('<documento>Valor de [PENDENTE: data] e outro [PENDENTE: nome].</documento>')
    expect(r.pendentes).toBe(2)
  })

  it('ignora [PENDENTE: fora do documento', () => {
    const r = parseAiOutput('<documento>Peça limpa.</documento>\n<notas_ao_advogado>[PENDENTE: resposta do advogado]</notas_ao_advogado>')
    expect(r.pendentes).toBe(0)
  })

  it('aceita notas vazias', () => {
    const r = parseAiOutput('<documento>Peça.</documento>\n<notas_ao_advogado></notas_ao_advogado>')
    expect(r.documento).toBe('Peça.')
    expect(r.notas).toBe('')
    expect(r.rawHadTags).toBe(true)
  })

  it('marca rawHadTags mesmo quando só notas vem', () => {
    const r = parseAiOutput('<notas_ao_advogado>só notas</notas_ao_advogado>')
    expect(r.documento).toBeNull()
    expect(r.notas).toBe('só notas')
    expect(r.rawHadTags).toBe(true)
  })
})

describe('parseOrFallback', () => {
  it('usa fallback quando texto não tem tags', () => {
    const r = parseOrFallback('Peça legada sem tags.')
    expect(r.documento).toBe('Peça legada sem tags.')
    expect(r.notas).toBeNull()
    expect(r.rawHadTags).toBe(false)
  })

  it('conta [PENDENTE: também no fallback', () => {
    const r = parseOrFallback('Texto com [PENDENTE: data].')
    expect(r.pendentes).toBe(1)
  })

  it('não cai no fallback quando há tags', () => {
    const r = parseOrFallback('<documento>com tag</documento>')
    expect(r.documento).toBe('com tag')
    expect(r.rawHadTags).toBe(true)
  })
})

describe('parseByFormatVersion', () => {
  it('formatVersion 1 usa fallback (texto inteiro)', () => {
    const r = parseByFormatVersion('Peça legada.', 1)
    expect(r.documento).toBe('Peça legada.')
  })

  it('formatVersion 2 exige tags (sem tag = documento nulo)', () => {
    const r = parseByFormatVersion('Texto sem tag.', 2)
    expect(r.documento).toBeNull()
  })

  it('formatVersion 2 extrai documento quando tags presentes', () => {
    const r = parseByFormatVersion('<documento>Novo.</documento>', 2)
    expect(r.documento).toBe('Novo.')
  })
})
