import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ClientStatusBadge } from './ClientStatusBadge'
import { validateClientForm } from './ClientForm'

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()

describe('ClientStatusBadge', () => {
  it('renderiza os 3 status com labels pt-BR distintas', () => {
    expect(text(renderToStaticMarkup(<ClientStatusBadge status='ativo' />))).toBe('Ativo')
    expect(text(renderToStaticMarkup(<ClientStatusBadge status='inativo' />))).toBe('Inativo')
    expect(text(renderToStaticMarkup(<ClientStatusBadge status='arquivado' />))).toBe('Arquivado')
  })

  it('cada status carrega o atributo data-status-badge pra teste', () => {
    const h = renderToStaticMarkup(<ClientStatusBadge status='arquivado' />)
    expect(h).toContain('data-status-badge="arquivado"')
  })
})

describe('validateClientForm', () => {
  it('ok com CPF válido PF', () => {
    expect(validateClientForm({ tipoPessoa: 'PF', nome: 'João', cpfOuCnpj: '111.444.777-35' })).toEqual({ ok: true })
  })
  it('recusa nome vazio', () => {
    expect(validateClientForm({ tipoPessoa: 'PF', nome: '   ', cpfOuCnpj: '11144477735' })).toEqual({ ok: false, field: 'nome' })
  })
  it('recusa CPF inválido', () => {
    expect(validateClientForm({ tipoPessoa: 'PF', nome: 'X', cpfOuCnpj: '111.444.777-36' })).toEqual({ ok: false, field: 'cpf_ou_cnpj' })
  })
  it('recusa CNPJ inválido quando tipo PJ', () => {
    expect(validateClientForm({ tipoPessoa: 'PJ', nome: 'ACME', cpfOuCnpj: '11.222.333/0001-82' })).toEqual({ ok: false, field: 'cpf_ou_cnpj' })
  })
  it('recusa email mal formado', () => {
    expect(validateClientForm({ tipoPessoa: 'PF', nome: 'X', cpfOuCnpj: '11144477735', email: 'bad' })).toEqual({ ok: false, field: 'email' })
  })
  it('aceita email vazio', () => {
    expect(validateClientForm({ tipoPessoa: 'PF', nome: 'X', cpfOuCnpj: '11144477735', email: '' })).toEqual({ ok: true })
  })
})
