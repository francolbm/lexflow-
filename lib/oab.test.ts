import { describe, it, expect } from 'vitest'
import { parseOab } from './oab'

describe('parseOab', () => {
  it('número e UF válidos: só dígitos e UF em maiúscula', () => {
    expect(parseOab({ number: ' 123.456 ', uf: 'ro' })).toEqual({ ok: true, empty: false, oab_number: '123456', oab_uf: 'RO' })
  })
  it('"SP 123456" no campo do número vira só os dígitos (a UF vem do seletor)', () => {
    expect(parseOab({ number: 'SP 123456', uf: 'SP' })).toEqual({ ok: true, empty: false, oab_number: '123456', oab_uf: 'SP' })
  })
  it('os dois vazios = sem OAB', () => {
    expect(parseOab({ number: '', uf: '' })).toEqual({ ok: true, empty: true })
    expect(parseOab({})).toEqual({ ok: true, empty: true })
  })
  it('um sem o outro é erro', () => {
    expect(parseOab({ number: '123456', uf: '' })).toEqual({ ok: false, error: 'Selecione a UF da OAB.' })
    expect(parseOab({ number: '', uf: 'SP' })).toEqual({ ok: false, error: 'Informe o número da OAB.' })
  })
  it('UF inexistente e número longo demais são recusados', () => {
    expect(parseOab({ number: '123', uf: 'XX' })).toMatchObject({ ok: false })
    expect(parseOab({ number: '12345678901', uf: 'SP' })).toMatchObject({ ok: false })
  })
})
