import { describe, it, expect } from 'vitest'
import { validateInvitePayload } from './member-invite'

describe('validateInvitePayload', () => {
  const base = {
    fullName: 'Joana Silva',
    email: 'joana@exemplo.com',
    cpf: '390.533.447-05', // CPF válido de teste
    phone: '(11) 91234-5678',
    orgRole: 'lawyer' as const,
    oabNumber: '123456',
    oabUf: 'SP',
  }

  it('aceita payload completo e válido com advogado', () => {
    expect(validateInvitePayload(base)).toEqual({ ok: true })
  })

  it('aceita assistente sem OAB mas com CPF válido', () => {
    const payload = { ...base, orgRole: 'assistant' as const, oabNumber: '', oabUf: '' }
    expect(validateInvitePayload(payload)).toEqual({ ok: true })
  })

  it('rejeita CPF vazio', () => {
    const payload = { ...base, cpf: '' }
    expect(validateInvitePayload(payload)).toEqual({ ok: false, error: 'CPF é obrigatório.' })
  })

  it('rejeita CPF com formato inválido', () => {
    const payload = { ...base, cpf: '111.111.111-11' }
    expect(validateInvitePayload(payload)).toEqual({ ok: false, error: 'CPF inválido.' })
  })

  it('rejeita telefone vazio', () => {
    const payload = { ...base, phone: '' }
    expect(validateInvitePayload(payload)).toEqual({ ok: false, error: 'Telefone é obrigatório.' })
  })

  it('rejeita telefone inválido (DDD errado ou tamanho fora)', () => {
    const payload = { ...base, phone: '(10) 91234-5678' }
    expect(validateInvitePayload(payload)).toEqual({ ok: false, error: 'Telefone inválido.' })
  })

  it('rejeita email mal formado', () => {
    const payload = { ...base, email: 'nao-e-email' }
    expect(validateInvitePayload(payload)).toEqual({ ok: false, error: 'E-mail inválido.' })
  })

  it('rejeita nome vazio', () => {
    const payload = { ...base, fullName: '  ' }
    expect(validateInvitePayload(payload)).toEqual({ ok: false, error: 'Nome completo é obrigatório.' })
  })

  it('exige OAB quando orgRole é lawyer', () => {
    const payload = { ...base, oabNumber: '', oabUf: '' }
    expect(validateInvitePayload(payload)).toEqual({ ok: false, error: 'OAB é obrigatória para cadastrar um Advogado.' })
  })

  it('exige UF da OAB mesmo com número', () => {
    const payload = { ...base, oabUf: '' }
    expect(validateInvitePayload(payload)).toEqual({ ok: false, error: 'UF da OAB é obrigatória.' })
  })

  it('rejeita orgRole inválido', () => {
    const payload = { ...base, orgRole: 'hacker' as unknown as 'lawyer' }
    expect(validateInvitePayload(payload)).toEqual({ ok: false, error: 'Cargo inválido.' })
  })
})
