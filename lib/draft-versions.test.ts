import { describe, it, expect } from 'vitest'
import { adjustmentBannerVersion, buildVersions, isTxt, pickVersion, versionOrigin, type DeliveryRow } from './draft-versions'

const row = (n: number, over: Partial<DeliveryRow> = {}): DeliveryRow => ({
  id: `d${n}`, version_no: n, created_at: `2026-11-23T1${n}:00:00Z`, notes: 'Rascunho gerado por IA — aguardando supervisão do assistente',
  generated_by_ai: true, delivery_files: [{ id: `f${n}`, original_name: `rascunho-ia-v${n}.txt` }], profiles: { full_name: 'Ana' }, ...over,
})

describe('versionOrigin', () => {
  it('IA, ajuste da IA e edição do escritório', () => {
    expect(versionOrigin({ generated_by_ai: true, notes: 'Rascunho gerado por IA' })).toBe('ia')
    expect(versionOrigin({ generated_by_ai: true, notes: 'Ajuste aplicado por IA — aguardando supervisão' })).toBe('ajuste_ia')
    expect(versionOrigin({ generated_by_ai: false, notes: 'Versão ajustada pelo escritório' })).toBe('manual')
    expect(versionOrigin({ generated_by_ai: null, notes: null })).toBe('manual')
  })
})

describe('buildVersions', () => {
  const rows = [row(1), row(2, { notes: 'Ajuste aplicado por IA' }), row(3), row(4, { notes: 'Ajuste aplicado por IA' }), row(5)]
  const v = buildVersions(rows, { d5: 'TEXTO V5', d4: 'TEXTO V4' }, ['pedido A', 'pedido B'])

  it('ordena da mais nova (atual) para a mais antiga', () => expect(v.map((x) => x.versionNo)).toEqual([5, 4, 3, 2, 1]))
  it('anexa o texto só das versões carregadas', () => {
    expect(v[0].text).toBe('TEXTO V5'); expect(v[1].text).toBe('TEXTO V4'); expect(v[2].text).toBeNull()
  })
  it('casa o k-ésimo pedido de ajuste com a k-ésima versão de ajuste', () => {
    expect(v.find((x) => x.versionNo === 2)!.adjustmentRequest).toBe('pedido A')
    expect(v.find((x) => x.versionNo === 4)!.adjustmentRequest).toBe('pedido B')
    expect(v.find((x) => x.versionNo === 5)!.adjustmentRequest).toBeNull()
  })
  it('guarda arquivo e autor; lista vazia -> vazia', () => {
    expect(v[0]).toMatchObject({ fileId: 'f5', fileName: 'rascunho-ia-v5.txt', authorName: 'Ana' })
    expect(buildVersions([], {})).toEqual([])
  })
  it('sem pedido correspondente o campo fica nulo (não quebra)', () => {
    expect(buildVersions([row(2, { notes: 'Ajuste aplicado por IA' })], {}, [])[0].adjustmentRequest).toBeNull()
  })
})

describe('pickVersion / banner / isTxt', () => {
  const v = buildVersions([row(1), row(2)], {})
  it('escolhida existente, senão a atual, senão null', () => {
    expect(pickVersion(v, 'd1')!.versionNo).toBe(1)
    expect(pickVersion(v, 'nao-existe')!.versionNo).toBe(2)
    expect(pickVersion(v, null)!.versionNo).toBe(2)
    expect(pickVersion([], null)).toBeNull()
  })
  it('?ajuste=N só vale para versão existente', () => {
    expect(adjustmentBannerVersion('2', v)).toBe(2)
    expect(adjustmentBannerVersion(['1', '2'], v)).toBe(1)
    for (const bad of ['9', '0', '-1', 'abc', '1.5', '', undefined]) expect(adjustmentBannerVersion(bad as string | undefined, v)).toBeNull()
  })
  it('isTxt', () => { expect(isTxt('a.TXT')).toBe(true); expect(isTxt('a.pdf')).toBe(false); expect(isTxt(null)).toBe(false) })
})
