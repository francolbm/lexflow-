// Formatação do payload de incomplete_draft (422) para o banner de UX (Fase C da Task #18).
import { describe, it, expect } from 'vitest'
import { formatIncompleteDraft } from './incomplete-draft-view'

const mk = (marker: string, line?: number) => (line === undefined ? { marker } : { marker, line })

describe('formatIncompleteDraft', () => {
  it('singular/plural: "1 lacuna" vs "3 lacunas"', () => {
    expect(formatIncompleteDraft({ markers: [mk('[A COMPLETAR]', 1)] }).countLabel).toBe('1 lacuna')
    expect(formatIncompleteDraft({ markers: [mk('[A COMPLETAR]', 1), mk('[A COMPLETAR]', 2), mk('[A COMPLETAR]', 3)] }).countLabel).toBe('3 lacunas')
  })

  it('mostra marcador com (linha N) quando a linha existe; sem parentesis quando não existe', () => {
    const r = formatIncompleteDraft({ markers: [mk('[A COMPLETAR]', 42), mk('[Nome do Advogado]')] })
    expect(r.visible[0]).toEqual({ text: '[A COMPLETAR]', line: 42, truncated: false })
    expect(r.visible[1]).toEqual({ text: '[Nome do Advogado]', line: undefined, truncated: false })
  })

  it('trunca marcador maior que 80 caracteres com ellipsis e marca truncated=true', () => {
    const longo = '[A COMPLETAR: ' + 'x'.repeat(200) + ']'
    const r = formatIncompleteDraft({ markers: [mk(longo, 7)] })
    expect(r.visible[0].text.length).toBeLessThanOrEqual(81) // 80 + '…'
    expect(r.visible[0].text.endsWith('…')).toBe(true)
    expect(r.visible[0].truncated).toBe(true)
  })

  it('até 10 visíveis; o resto vira "… e mais N lacunas"', () => {
    const markers = Array.from({ length: 12 }, (_, i) => mk(`[A COMPLETAR ${i + 1}]`, i + 1))
    const r = formatIncompleteDraft({ markers })
    expect(r.visible).toHaveLength(10)
    expect(r.overflow).toBe(2)
    expect(r.overflowLabel).toBe('… e mais 2 lacunas')
  })

  it('overflow de 1 usa singular', () => {
    const markers = Array.from({ length: 11 }, (_, i) => mk(`[A COMPLETAR ${i + 1}]`, i + 1))
    expect(formatIncompleteDraft({ markers }).overflowLabel).toBe('… e mais 1 lacuna')
  })

  it('sem overflow: overflow=0 e overflowLabel vazio', () => {
    const r = formatIncompleteDraft({ markers: [mk('[A COMPLETAR]', 1), mk('[A COMPLETAR]', 2)] })
    expect(r.overflow).toBe(0)
    expect(r.overflowLabel).toBe('')
  })

  it('payload com markers vazio ou ausente devolve lista vazia e singular 0', () => {
    expect(formatIncompleteDraft({ markers: [] })).toMatchObject({ countLabel: '0 lacunas', visible: [], overflow: 0 })
    expect(formatIncompleteDraft({})).toMatchObject({ countLabel: '0 lacunas', visible: [] })
  })

  it('ignora entradas malformadas do servidor (defensivo contra erro de contrato)', () => {
    // markers: unknown no helper aceita entradas heterogêneas; aqui garantimos que só marker:string válido passa.
    const r = formatIncompleteDraft({ markers: [mk('[ok]', 1), null, { line: 2 }, { marker: '' }, mk('[outro]')] })
    expect(r.visible.map((v) => v.text)).toEqual(['[ok]', '[outro]'])
  })
})
