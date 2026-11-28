// Task #18: detecta marcadores de lacuna que não podem sair numa peça assinada.
import { describe, it, expect } from 'vitest'
import { detectIncompleteMarkers } from './incomplete-markers'

describe('detectIncompleteMarkers', () => {
  it('pega [A COMPLETAR] simples e detalhado, com o número da linha certo', () => {
    const text = 'Linha 1\nmulta de 15% [A COMPLETAR: anexar o contrato]\nLinha 3\nSão Paulo, [A COMPLETAR].'
    const m = detectIncompleteMarkers(text)
    expect(m).toHaveLength(2)
    expect(m[0]).toEqual({ marker: '[A COMPLETAR: anexar o contrato]', line: 2 })
    expect(m[1]).toMatchObject({ marker: '[A COMPLETAR]', line: 4 })
  })

  it('[Nome do Advogado], [Nome do(a) Advogado(a)] e [Nome da Advogada] (tolerante a do(a))', () => {
    expect(detectIncompleteMarkers('[Nome do Advogado]').map((x) => x.marker)).toEqual(['[Nome do Advogado]'])
    expect(detectIncompleteMarkers('**[Nome do(a) Advogado(a))]**')).toHaveLength(1)
    expect(detectIncompleteMarkers('[Nome da Advogada]')).toHaveLength(1)
  })

  it('OAB/___ nº [______]: o colchete em branco é pego pelo padrão genérico (bloqueia do mesmo jeito)', () => {
    const m = detectIncompleteMarkers('OAB/___ nº [______]')
    expect(m).toHaveLength(1)
    expect(m[0].marker).toBe('[______]')
  })

  it('[data por completar], [________] genérico e [preencher ...]', () => {
    expect(detectIncompleteMarkers('Data: [data por completar]')).toHaveLength(1)
    expect(detectIncompleteMarkers('campo [________] aqui')).toHaveLength(1)
    expect(detectIncompleteMarkers('[preencher com o foro]')).toHaveLength(1)
  })

  it('insensível a caixa e tolerante a espaço duplo', () => {
    expect(detectIncompleteMarkers('[a completar: foro]')).toHaveLength(1)
    expect(detectIncompleteMarkers('[A  COMPLETAR com dois espaços]')).toHaveLength(1)
  })

  it('várias ocorrências na mesma linha são todas detectadas', () => {
    const m = detectIncompleteMarkers('[A COMPLETAR: nome] e [A COMPLETAR: data] na mesma linha')
    expect(m).toHaveLength(2)
    expect(m.every((x) => x.line === 1)).toBe(true)
  })

  it('texto limpo não acusa nada; "completar" fora de colchete não bloqueia', () => {
    expect(detectIncompleteMarkers('Peça completa. Favor completar o pagamento em 30 dias.')).toEqual([])
    expect(detectIncompleteMarkers('Dá-se à causa o valor de R$ 100,00 (cem reais).')).toEqual([])
  })
})
