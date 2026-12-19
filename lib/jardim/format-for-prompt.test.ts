import { describe, it, expect } from 'vitest'
import { formatRetrievedForPrompt } from './format-for-prompt'

describe('formatRetrievedForPrompt', () => {
  it('retorna string vazia quando não há chunks', () => {
    expect(formatRetrievedForPrompt([])).toBe('')
  })

  it('formata bloco com atribuição CNJ (Portaria 374/2026 §5º)', () => {
    const out = formatRetrievedForPrompt([
      { codigo: 'CPC', numero: '5', texto: '**Art. 5º** Aquele que de qualquer forma participa do processo deve comportar-se de acordo com a boa-fé.', materia: ['PARTE GERAL'], urn: 'urn:lex:br:...', fonte_url: 'https://raw.githubusercontent.com/ctresb/leis/abc/x.md', score: 0.9 },
    ])
    expect(out).toContain('FONTES DO JARDIM MURADO - LEGISLAÇÃO')
    expect(out).toContain('CPC Art. 5')
    expect(out).toContain('urn:lex:br:')
    expect(out).toContain('boa-fé')
  })

  it('inclui instrução explícita de citar URN (Portaria CNJ 374/2026 §5º)', () => {
    const out = formatRetrievedForPrompt([
      { codigo: 'CPC', numero: '5', texto: 'x', materia: [], urn: 'u', fonte_url: null, score: 0.9 },
    ])
    expect(out).toContain('Portaria CNJ 374/2026')
    expect(out).toMatch(/indique a URN|cite a URN/i)
  })
})
