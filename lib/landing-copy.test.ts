import { describe, it, expect } from 'vitest'
import {
  HERO_COPY,
  PROOF_ITEMS,
  COMO_FUNCIONA_STEPS,
  DIFERENCIAIS_CARDS,
  APRENDIZADO_COPY,
  FAQ_ITEMS,
  CARA_DO_PRODUTO_COPY,
} from './landing-copy'

describe('landing copy', () => {
  it('HERO_COPY tem CTA primário Solicitar Acesso', () => {
    expect(HERO_COPY.ctaPrimary).toBe('Solicitar Acesso')
  })

  it('HERO_COPY CTA secundário é Como funciona', () => {
    expect(HERO_COPY.ctaSecondary).toBe('Como funciona')
  })

  it('PROOF_ITEMS tem exatamente 3 itens e cita 5.204 artigos', () => {
    expect(PROOF_ITEMS).toHaveLength(3)
    const all = PROOF_ITEMS.map(p => `${p.title} ${p.detail}`).join(' ')
    expect(all).toContain('5.204')
  })

  it('COMO_FUNCIONA_STEPS tem exatamente 4 passos', () => {
    expect(COMO_FUNCIONA_STEPS).toHaveLength(4)
  })

  it('DIFERENCIAIS_CARDS tem exatamente 4 cards', () => {
    expect(DIFERENCIAIS_CARDS).toHaveLength(4)
  })

  it('FAQ_ITEMS tem exatamente 5 perguntas', () => {
    expect(FAQ_ITEMS).toHaveLength(5)
  })

  it('cita a Portaria CNJ 374/2026 em pelo menos 2 constantes', () => {
    const all = [
      HERO_COPY.subcopy,
      PROOF_ITEMS.map(p => `${p.title} ${p.detail}`).join(' '),
      FAQ_ITEMS.map(f => `${f.question} ${f.answer}`).join(' '),
    ].join(' ')
    const matches = all.match(/374\/2026/g) ?? []
    expect(matches.length).toBeGreaterThanOrEqual(2)
  })

  it('não menciona o nome do jurista curador', () => {
    const all = [
      HERO_COPY.subcopy,
      DIFERENCIAIS_CARDS.map(c => c.body).join(' '),
      APRENDIZADO_COPY.paragraph,
      FAQ_ITEMS.map(f => f.answer).join(' '),
      CARA_DO_PRODUTO_COPY.step1.body,
      CARA_DO_PRODUTO_COPY.step2.body,
      CARA_DO_PRODUTO_COPY.step3.body,
    ].join(' ')
    expect(all).not.toContain('Gabriel')
  })

  it('CARA_DO_PRODUTO_COPY tem exatamente 3 passos com headline e body', () => {
    const steps = [CARA_DO_PRODUTO_COPY.step1, CARA_DO_PRODUTO_COPY.step2, CARA_DO_PRODUTO_COPY.step3]
    expect(steps).toHaveLength(3)
    for (const s of steps) {
      expect(s.headline.length).toBeGreaterThan(5)
      expect(s.body.length).toBeGreaterThan(20)
    }
  })

  it('CARA_DO_PRODUTO_COPY passo 3 cita CNJ 374/2026 no selo', () => {
    expect(CARA_DO_PRODUTO_COPY.step3.mock.selo).toContain('374/2026')
  })

  it('não usa linguagem de Canal de Lacunas (fase 1-A está com flag OFF)', () => {
    const all = `${APRENDIZADO_COPY.paragraph} ${DIFERENCIAIS_CARDS.map(c => c.body).join(' ')}`
    expect(all.toLowerCase()).not.toContain('canal de lacuna')
    expect(all.toLowerCase()).not.toContain('contribuição')
  })
})
