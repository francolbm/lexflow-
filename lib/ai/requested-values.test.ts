import { describe, it, expect } from 'vitest'
import { findMissingRequested } from './requested-values'

const REQUEST = 'Atualizar o valor da causa para R$ 38.500,00, considerando INPC de 5,2% exatos no período.'

describe('findMissingRequested', () => {
  it('aponta o total que a versão não usou', () => {
    expect(findMissingRequested(REQUEST, 'INPC de 5,2%: R$ 1.482,00. Total R$ 36.100,00.')).toEqual(['R$ 38.500,00'])
  })
  it('aponta o percentual que sumiu (falha da v2)', () => {
    expect(findMissingRequested('causa de R$ 36.000,00 com INPC de aproximadamente 4,5%', 'INPC: R$ 1.382,00. Total R$ 36.000,00.'))
      .toEqual(['4,5%'])
  })
  it('tudo presente: lista vazia, mesmo com outra grafia', () => {
    expect(findMissingRequested(REQUEST, 'INPC de 5,20 % e causa de R$38500.')).toEqual([])
    expect(findMissingRequested('multa de 20 por cento, causa de R$ 38,5 mil', 'multa de 20% e R$ 38.500,00')).toEqual([])
  })
  it('não confunde números parecidos', () => {
    expect(findMissingRequested('INPC de 5,2%', 'índice de 15,2% e de 5,25%')).toEqual(['5,2%'])
    expect(findMissingRequested('R$ 38.500', 'R$ 138.500,00 e R$ 38.500,50')).toEqual(['R$ 38.500'])
  })
  it('sem repetir o mesmo item e sem inventar itens quando o pedido não cita números', () => {
    expect(findMissingRequested('R$ 10,00, repito: R$ 10', 'nada')).toEqual(['R$ 10,00'])
    expect(findMissingRequested('Incluir pedido de tutela de urgência, art. 300, até 12/05/2026', 'texto')).toEqual([])
  })
})
