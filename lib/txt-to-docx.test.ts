import { describe, expect, it } from 'vitest'
import type { OfficeBranding } from './office-branding'
import { sanitizeHex, toDocxFileName, txtToDocxBuffer } from './txt-to-docx'

const baseBranding: OfficeBranding = {
  displayName: 'Escritório Teste',
  phone: '(11) 99999-0000',
  primaryColorHex: '#d4af37',
  logo: null,
  endereco: {
    logradouro: 'Rua A', numero: '100', complemento: null, bairro: 'Centro',
    cidade: 'São Paulo', estado: 'SP', cep: '01000-000', cnpj: '11.222.333/0001-81',
  },
  owner: { fullName: 'Dr. Fulano', oabNumber: '123456', oabUf: 'SP' },
}

describe('toDocxFileName', () => {
  it('troca .txt por .docx', () => {
    expect(toDocxFileName('peca.txt')).toBe('peca.docx')
  })

  it('troca qualquer extensão por .docx', () => {
    expect(toDocxFileName('rascunho.pdf')).toBe('rascunho.docx')
  })

  it('adiciona .docx se não há extensão', () => {
    expect(toDocxFileName('peca')).toBe('peca.docx')
  })

  it('cai no fallback peca.docx quando o nome é vazio', () => {
    expect(toDocxFileName('')).toBe('peca.docx')
  })

  it('preserva acentos e espaços no nome base', () => {
    expect(toDocxFileName('Petição Inicial - João.txt')).toBe('Petição Inicial - João.docx')
  })
})

describe('txtToDocxBuffer', () => {
  it('retorna buffer não vazio', async () => {
    const buf = await txtToDocxBuffer('Peça teste')
    expect(buf).toBeInstanceOf(Buffer)
    expect(buf.length).toBeGreaterThan(0)
  })

  it('DOCX começa com assinatura ZIP (PK) — DOCX é um zip', async () => {
    const buf = await txtToDocxBuffer('qualquer')
    expect(buf.slice(0, 2).toString()).toBe('PK')
  })

  it('aceita texto vazio sem quebrar', async () => {
    const buf = await txtToDocxBuffer('')
    expect(buf.length).toBeGreaterThan(0)
  })

  it('aceita branding com todos os campos preenchidos', async () => {
    const buf = await txtToDocxBuffer('Peça com branding', baseBranding)
    expect(buf.slice(0, 2).toString()).toBe('PK')
    expect(buf.length).toBeGreaterThan(0)
  })

  it('aceita branding sem logo (logo null)', async () => {
    const buf = await txtToDocxBuffer('Peça', { ...baseBranding, logo: null })
    expect(buf.slice(0, 2).toString()).toBe('PK')
  })

  it('aceita branding sem endereço', async () => {
    const buf = await txtToDocxBuffer('Peça', { ...baseBranding, endereco: null })
    expect(buf.slice(0, 2).toString()).toBe('PK')
  })

  it('aceita branding sem owner', async () => {
    const buf = await txtToDocxBuffer('Peça', { ...baseBranding, owner: null })
    expect(buf.slice(0, 2).toString()).toBe('PK')
  })
})

describe('sanitizeHex', () => {
  it('aceita hex válido com #', () => {
    expect(sanitizeHex('#D4AF37')).toBe('d4af37')
  })

  it('aceita hex válido sem #', () => {
    expect(sanitizeHex('0a192f')).toBe('0a192f')
  })

  it('rejeita hex de 3 caracteres', () => {
    expect(sanitizeHex('#fff')).toBeNull()
  })

  it('rejeita string com caracteres não-hex', () => {
    expect(sanitizeHex('red')).toBeNull()
    expect(sanitizeHex('#xyz123')).toBeNull()
  })

  it('devolve null pra null, undefined ou string vazia', () => {
    expect(sanitizeHex(null)).toBeNull()
    expect(sanitizeHex(undefined)).toBeNull()
    expect(sanitizeHex('')).toBeNull()
  })
})
