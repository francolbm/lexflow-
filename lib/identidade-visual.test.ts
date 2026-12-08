import { describe, it, expect } from 'vitest'
import { validateIdentityPatch } from './identidade-visual'

describe('validateIdentityPatch', () => {
  it('ok com cor hex válida (normaliza pra minúsculas)', () => {
    const r = validateIdentityPatch({ corPrimaria: '#0A192F' })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.patch).toEqual({ cor_primaria: '#0a192f', nome_fantasia_pdf: null })
  })
  it('recusa cor hex malformada', () => {
    expect(validateIdentityPatch({ corPrimaria: 'vermelho' })).toMatchObject({ ok: false, status: 400, field: 'corPrimaria' })
    expect(validateIdentityPatch({ corPrimaria: '#zzz' })).toMatchObject({ ok: false, status: 400, field: 'corPrimaria' })
    expect(validateIdentityPatch({ corPrimaria: '#fff' })).toMatchObject({ ok: false, status: 400 })
  })
  it('aceita cor vazia/null (fallback padrão PennaJus)', () => {
    expect(validateIdentityPatch({ corPrimaria: null }).ok).toBe(true)
    expect(validateIdentityPatch({ corPrimaria: '' }).ok).toBe(true)
  })
  it('recusa nome_fantasia_pdf com mais de 80 chars', () => {
    const r = validateIdentityPatch({ nomeFantasiaPdf: 'x'.repeat(81) })
    expect(r).toMatchObject({ ok: false, status: 400, field: 'nomeFantasiaPdf' })
  })
  it('ok com ambos preenchidos válidos', () => {
    const r = validateIdentityPatch({ corPrimaria: '#aabbcc', nomeFantasiaPdf: 'Franco Advocacia' })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.patch).toEqual({ cor_primaria: '#aabbcc', nome_fantasia_pdf: 'Franco Advocacia' })
  })
  it('recusa body não objeto', () => {
    expect(validateIdentityPatch(null)).toMatchObject({ ok: false, status: 400 })
    expect(validateIdentityPatch('texto')).toMatchObject({ ok: false, status: 400 })
  })
})
