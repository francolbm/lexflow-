import { isValidCpf, isValidPhoneBR, onlyDigits, UFS } from './br-format'

export type MemberOrgRole = 'lawyer' | 'assistant' | 'admin'
export const MEMBER_ORG_ROLES: readonly MemberOrgRole[] = ['lawyer', 'assistant', 'admin'] as const

export interface InvitePayload {
  fullName: string
  email: string
  cpf: string
  phone: string
  orgRole: MemberOrgRole
  oabNumber?: string
  oabUf?: string
}

export type InviteValidation = { ok: true } | { ok: false; error: string }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateInvitePayload(p: InvitePayload): InviteValidation {
  if (!p.fullName || !p.fullName.trim()) {
    return { ok: false, error: 'Nome completo é obrigatório.' }
  }
  if (!p.email || !EMAIL_RE.test(p.email.trim())) {
    return { ok: false, error: 'E-mail inválido.' }
  }
  if (!p.cpf || !onlyDigits(p.cpf)) {
    return { ok: false, error: 'CPF é obrigatório.' }
  }
  if (!isValidCpf(p.cpf)) {
    return { ok: false, error: 'CPF inválido.' }
  }
  if (!p.phone || !onlyDigits(p.phone)) {
    return { ok: false, error: 'Telefone é obrigatório.' }
  }
  if (!isValidPhoneBR(p.phone)) {
    return { ok: false, error: 'Telefone inválido.' }
  }
  if (!MEMBER_ORG_ROLES.includes(p.orgRole)) {
    return { ok: false, error: 'Cargo inválido.' }
  }
  if (p.orgRole === 'lawyer') {
    if (!p.oabNumber || !p.oabNumber.trim()) {
      return { ok: false, error: 'OAB é obrigatória para cadastrar um Advogado.' }
    }
    if (!p.oabUf || !p.oabUf.trim()) {
      return { ok: false, error: 'UF da OAB é obrigatória.' }
    }
    if (!(UFS as readonly string[]).includes(p.oabUf)) {
      return { ok: false, error: 'UF da OAB inválida.' }
    }
  }
  return { ok: true }
}
