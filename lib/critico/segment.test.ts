import { describe, it, expect } from 'vitest'
import { segmentarPeca } from './segment'

describe('segmentarPeca', () => {
  it('separa por parágrafos em branco', () => {
    const r = segmentarPeca('P1\n\nP2\n\nP3')
    expect(r).toHaveLength(3)
    expect(r[0]).toEqual({ id: 't0', texto: 'P1', startOffset: 0, endOffset: 2 })
    expect(r[2].texto).toBe('P3')
  })
  it('ignora parágrafos vazios', () => {
    const r = segmentarPeca('P1\n\n\n\nP2')
    expect(r).toHaveLength(2)
  })
  it('devolve 1 trecho pra texto sem quebra dupla', () => {
    const r = segmentarPeca('linha única\nsem dupla quebra')
    expect(r).toHaveLength(1)
  })
})
