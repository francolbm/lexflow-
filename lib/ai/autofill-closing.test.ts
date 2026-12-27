import { describe, expect, it } from 'vitest'
import {
  autofillClosingBlock, formatAdvogadoLine, formatDateExtenso, type ClosingData,
} from './autofill-closing'

const fullData: ClosingData = {
  cityUf: 'São Paulo/SP',
  dateISO: '2026-12-27',
  advogado: { fullName: 'João da Silva', oabNumber: '123456', oabUf: 'SP' },
}

describe('formatDateExtenso', () => {
  it('formata data no padrão pt-BR por extenso', () => {
    expect(formatDateExtenso('2026-12-27')).toBe('27 de dezembro de 2026')
    expect(formatDateExtenso('2027-01-20')).toBe('20 de janeiro de 2027')
  })

  it('devolve o próprio ISO quando mês inválido', () => {
    expect(formatDateExtenso('2026-13-01')).toBe('2026-13-01')
  })

  it('devolve o próprio ISO quando parcelado inválido', () => {
    expect(formatDateExtenso('abc')).toBe('abc')
  })
})

describe('formatAdvogadoLine', () => {
  it('monta linha padrão com nome e OAB', () => {
    expect(formatAdvogadoLine(fullData.advogado)).toBe('João da Silva — OAB/SP 123456')
  })

  it('devolve null se advogado null', () => {
    expect(formatAdvogadoLine(null)).toBeNull()
  })

  it('preserva acentos e espaços no nome', () => {
    expect(formatAdvogadoLine({ fullName: 'Maria José da Conceição', oabNumber: '98765', oabUf: 'RJ' }))
      .toBe('Maria José da Conceição — OAB/RJ 98765')
  })
})

describe('autofillClosingBlock', () => {
  it('substitui "[Local], [A COMPLETAR: data]" numa linha só', () => {
    const input = 'Pede deferimento.\n\n[Local], [A COMPLETAR: data].'
    expect(autofillClosingBlock(input, fullData))
      .toBe('Pede deferimento.\n\nSão Paulo/SP, 27 de dezembro de 2026.')
  })

  it('substitui [Local] isolado', () => {
    const input = '[Local]\n[A COMPLETAR: data]'
    expect(autofillClosingBlock(input, fullData))
      .toBe('São Paulo/SP\n27 de dezembro de 2026')
  })

  it('substitui [A COMPLETAR: data] sem [Local]', () => {
    const input = 'Protocolo em [A COMPLETAR: data].'
    expect(autofillClosingBlock(input, fullData))
      .toBe('Protocolo em 27 de dezembro de 2026.')
  })

  it('substitui [A COMPLETAR: nome do advogado, número de inscrição na OAB]', () => {
    const input = '____________________\n[A COMPLETAR: nome do advogado, número de inscrição na OAB]'
    expect(autofillClosingBlock(input, fullData))
      .toBe('____________________\nJoão da Silva — OAB/SP 123456')
  })

  it('substitui [Nome do Advogado]', () => {
    const input = '[Nome do Advogado]'
    expect(autofillClosingBlock(input, fullData)).toBe('João da Silva — OAB/SP 123456')
  })

  it('substitui [Nome da Advogada]', () => {
    const input = '[Nome da Advogada]'
    expect(autofillClosingBlock(input, fullData)).toBe('João da Silva — OAB/SP 123456')
  })

  it('NÃO toca em [A COMPLETAR: ...] de lacunas factuais do briefing', () => {
    const input = 'Multa contratual de 15% [A COMPLETAR: cláusula do contrato não indicada no briefing]'
    expect(autofillClosingBlock(input, fullData)).toBe(input)
  })

  it('NÃO toca em [A COMPLETAR] genérico', () => {
    const input = 'Valor pago em [A COMPLETAR].'
    expect(autofillClosingBlock(input, fullData)).toBe(input)
  })

  it('preserva [Local] quando cityUf é null (não tem o que colocar)', () => {
    const input = '[Local], [A COMPLETAR: data].'
    const data: ClosingData = { ...fullData, cityUf: null }
    // data sozinha é preenchida; [Local] continua intacto porque não temos cidade
    expect(autofillClosingBlock(input, data)).toBe('[Local], 27 de dezembro de 2026.')
  })

  it('preserva [A COMPLETAR: nome do advogado, ...] quando advogado é null', () => {
    const input = '[A COMPLETAR: nome do advogado, número de inscrição na OAB]'
    const data: ClosingData = { ...fullData, advogado: null }
    expect(autofillClosingBlock(input, data)).toBe(input)
  })

  it('substitui múltiplas ocorrências do mesmo placeholder', () => {
    const input = '[Nome do Advogado]\n\n[Nome do Advogado]'
    expect(autofillClosingBlock(input, fullData))
      .toBe('João da Silva — OAB/SP 123456\n\nJoão da Silva — OAB/SP 123456')
  })

  it('cidade sem UF também funciona', () => {
    const data: ClosingData = { ...fullData, cityUf: 'São Paulo' }
    expect(autofillClosingBlock('[Local], [A COMPLETAR: data].', data))
      .toBe('São Paulo, 27 de dezembro de 2026.')
  })

  it('substitui [A COMPLETAR: cidade] e [A COMPLETAR: local]', () => {
    expect(autofillClosingBlock('[A COMPLETAR: cidade]', fullData)).toBe('São Paulo/SP')
    expect(autofillClosingBlock('[A COMPLETAR: local]', fullData)).toBe('São Paulo/SP')
  })
})
