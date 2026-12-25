import { describe, it, expect } from 'vitest'
import { isSafeRelativePath } from './safe-redirect'

describe('isSafeRelativePath (guard do ?next= do /auth/callback)', () => {
  it('aceita caminho relativo iniciado por /', () => {
    expect(isSafeRelativePath('/alterar-senha')).toBe(true)
    expect(isSafeRelativePath('/dashboard')).toBe(true)
    expect(isSafeRelativePath('/')).toBe(true)
  })

  it('rejeita URL absoluta com protocolo', () => {
    expect(isSafeRelativePath('https://evil.com')).toBe(false)
    expect(isSafeRelativePath('http://evil.com')).toBe(false)
  })

  it('rejeita protocol-relative //evil.com (open redirect clássico)', () => {
    expect(isSafeRelativePath('//evil.com')).toBe(false)
    expect(isSafeRelativePath('//')).toBe(false)
  })

  it('rejeita caminho que não começa por /', () => {
    expect(isSafeRelativePath('alterar-senha')).toBe(false)
    expect(isSafeRelativePath('javascript:alert(1)')).toBe(false)
  })

  it('rejeita string vazia', () => {
    expect(isSafeRelativePath('')).toBe(false)
  })
})
