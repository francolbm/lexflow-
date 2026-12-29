import { describe, expect, it } from 'vitest'
import { sanitizeDraft } from './sanitize'

describe('sanitizeDraft', () => {
  it('remove caractere cirílico oculto dentro de palavra latina (caso федеral)', () => {
    // 'феде' são 4 cirílicos que visualmente imitam 'fede'. A sanitização
    // só REMOVE (não conserta): deixa o buraco visível pro revisor notar.
    const entrada = 'Justiça федеral competente para a causa.'
    const { text, report } = sanitizeDraft(entrada)
    expect(text).toBe('Justiça ral competente para a causa.')
    expect(report.foreignScriptCount).toBe(4)
  })

  it('preserva acentos e ç do português', () => {
    const entrada = 'Ação de execução, parágrafo único, obrigação, Município.'
    const { text, report } = sanitizeDraft(entrada)
    expect(text).toBe(entrada)
    expect(report.foreignScriptCount).toBe(0)
  })

  it('remove linha composta apenas por [A COMPLETAR …]', () => {
    const entrada = [
      'Parágrafo normal.',
      '[A COMPLETAR com jurisprudência do STJ]',
      'Parágrafo seguinte.',
    ].join('\n')
    const { text, report } = sanitizeDraft(entrada)
    expect(text).toContain('Parágrafo normal.')
    expect(text).toContain('Parágrafo seguinte.')
    expect(text).not.toContain('[A COMPLETAR')
    expect(report.completarLinesRemoved).toBe(1)
  })

  it('preserva menção inline a [A COMPLETAR] dentro de frase', () => {
    const entrada = 'O autor deixou o item marcado como [A COMPLETAR] no manuscrito original.'
    const { text, report } = sanitizeDraft(entrada)
    expect(text).toBe(entrada)
    expect(report.completarLinesRemoved).toBe(0)
  })

  it('remove zero-width space e BOM', () => {
    const entrada = 'Texto\u200Bcom\uFEFFinvisíveis'
    const { text, report } = sanitizeDraft(entrada)
    expect(text).toBe('Textocominvisíveis')
    expect(report.invisibleCount).toBe(2)
  })

  it('colapsa quebras extras geradas por remoção de linha', () => {
    const entrada = 'A\n\n[A COMPLETAR x]\n\nB'
    const { text } = sanitizeDraft(entrada)
    expect(text).toBe('A\n\nB')
  })
})
