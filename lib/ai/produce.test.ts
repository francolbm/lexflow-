// Fix de 26/11/2026: prompt de ajuste sem exemplos contaminantes + filtro de recados da IA.
import { describe, it, expect, vi } from 'vitest'
import { FakeDb, uid } from '@/lib/test-utils/fake-supabase'

const ai = vi.hoisted(() => ({ text: '', truncated: false }))
vi.mock('@/lib/ai/claude', async (original) => ({
  ...(await original<typeof import('@/lib/ai/claude')>()),
  generateWithClaudeDetailed: vi.fn(async () => ({ text: ai.text, truncated: ai.truncated })),
}))
vi.mock('@/lib/ai/extract-text', () => ({ extractSupportFilesText: async () => '' }))

import { TRUNCATION_NOTICE } from '@/lib/ai/claude'
import { ADJUST_SYSTEM_PROMPT, guardAgainstAiNotes, produceAdjustment, produceInitialDraft } from './produce'

const clean = (t: string) => guardAgainstAiNotes(t).text

describe('ADJUST_SYSTEM_PROMPT', () => {
  it('não carrega valores/datas reais nem pede nota ao revisor', () => {
    expect(ADJUST_SYSTEM_PROMPT).not.toMatch(/15\.000|18\.500|16\.050|1\.050|\d{2}\/\d{2}\/\d{4}/)
    expect(ADJUST_SYSTEM_PROMPT).not.toMatch(/item 5b|inclua nota|campo separado/i)
    expect(ADJUST_SYSTEM_PROMPT).toContain('R$ [VALOR_PRINCIPAL_NOVO]')
    expect(ADJUST_SYSTEM_PROMPT).toContain('VALOR PEDIDO PELO REVISOR é a fonte de verdade')
    expect(ADJUST_SYSTEM_PROMPT).toContain('7. NOTAS AO REVISOR')
  })
  it('regra 8-bis (enxuta): percentual prevalece, sem derivar por diferença e sem percentual de exemplo', () => {
    expect(ADJUST_SYSTEM_PROMPT).toContain('8. PERCENTUAIS E VALORES PEDIDOS PELO REVISOR')
    expect(ADJUST_SYSTEM_PROMPT).toContain('aplique a exceção do item 8')
    expect(ADJUST_SYSTEM_PROMPT).toContain('EXCEÇÃO À REGRA 5')
    expect(ADJUST_SYSTEM_PROMPT).toMatch(/NUNCA obtenha uma\s+rubrica ou um percentual por diferença/)
    expect(ADJUST_SYSTEM_PROMPT).not.toMatch(/\d\s*%/)
    expect(ADJUST_SYSTEM_PROMPT.indexOf('8. PERCENTUAIS')).toBeLessThan(ADJUST_SYSTEM_PROMPT.indexOf('REGRAS COMPLEMENTARES'))
  })
})

describe('guardAgainstAiNotes', () => {
  it('sem marcadores o texto volta idêntico ([A COMPLETAR], aviso de truncamento e português legítimo)', () => {
    const t = 'Diante de todo: o exposto.\nDO MÉTODO: perícia.\nCPF: [A COMPLETAR]\nQuanto à observação feita pelo réu.\n\n\n---\n' + TRUNCATION_NOTICE
    expect(guardAgainstAiNotes(t)).toEqual({ text: t, removed: [] })
  })
  it('remove a nota no fim da peça junto com o separador', () => {
    const r = guardAgainstAiNotes('Dá-se à causa o valor de R$ 100,00.\n\n---\n\n**[NOTA AO REVISOR: confirmar os juros.]**')
    expect(r.text).toBe('Dá-se à causa o valor de R$ 100,00.')
    expect(r.removed).toEqual(['[NOTA AO REVISOR: confirmar os juros.]'])
  })
  it('nota no meio da linha, com colchete aninhado e vários parágrafos', () => {
    expect(clean('Valor de R$ 100,00 [Observação: ver [A COMPLETAR]\n\ne conferir]. Requer a citação.'))
      .toBe('Valor de R$ 100,00. Requer a citação.')
  })
  it('rótulo solto leva o recado que vem depois, sem tocar o parágrafo seguinte', () => {
    expect(clean('Texto A.\n\n[OBSERVAÇÃO] O cálculo diverge\nem alguns reais.\n\nTexto B.')).toBe('Texto A.\n\nTexto B.')
    expect(clean('Valor R$ 1,00. [NOTA AO REVISOR]: conferir.\nTexto B.')).toBe('Valor R$ 1,00.\nTexto B.')
  })
  it('colchete sem fechamento remove só até o fim do parágrafo', () => {
    expect(clean('A.\n\n[NOTA AO REVISOR: cortada\n\nB.')).toBe('A.\n\nB.')
  })
  it('TODO: remove até o fim da linha; [A CONFIRMAR] vira [A COMPLETAR]', () => {
    expect(clean('A.\nTODO: revisar foro\nB.')).toBe('A.\nB.')
    const r = guardAgainstAiNotes('Valor de R$ [A CONFIRMAR].')
    expect(r.text).toBe('Valor de R$ [A COMPLETAR].')
    expect(r.removed).toHaveLength(1)
  })
})

describe('geração grava a peça limpa e registra no audit_log', () => {
  const seed = () => {
    const demandId = uid()
    const db = new FakeDb({ demands: [{ id: demandId, organization_id: uid(), adjustment_notes: 'mudar valor' }] })
    return { db, demandId }
  }
  const audit = (db: FakeDb, action: string) => db.rows('audit_logs').find((a) => a.action === action)!.new_data

  it('rascunho e ajuste: filtro + flag; aviso de truncamento preservado após nota cortada', async () => {
    const { db, demandId } = seed()
    ai.text = 'PEÇA 1'; ai.truncated = false
    await produceInitialDraft(db as never, demandId, uid())
    expect(audit(db, 'ai_generate_draft')).not.toHaveProperty('ai_notes_stripped')

    ai.text = 'PEÇA 2\n\n[NOTA AO REVISOR: sem fechamento'; ai.truncated = true
    const r = await produceAdjustment(db as never, demandId, uid())
    expect(r.text).toBe('PEÇA 2' + TRUNCATION_NOTICE)
    expect(Object.entries(db.files).find(([path]) => path.endsWith('2-rascunho-ia.txt'))![1]).toBe(r.text)
    expect(audit(db, 'ai_apply_adjustment')).toMatchObject({ ai_notes_stripped: true, ai_notes_removed: ['[NOTA AO REVISOR: sem fechamento'] })
  })
  it('ajuste que não traz um item do pedido registra no audit_log, sem mexer na peça', async () => {
    const { db, demandId } = seed()
    db.rows('demands')[0].adjustment_notes = 'Causa de R$ 38.500,00 com INPC de 5,2%'
    ai.text = 'PEÇA 1'; ai.truncated = false
    await produceInitialDraft(db as never, demandId, uid())
    expect(audit(db, 'ai_generate_draft')).not.toHaveProperty('requested_values_missing')

    ai.text = 'INPC de 5,2%. Valor da causa: R$ 36.100,00.'
    const r = await produceAdjustment(db as never, demandId, uid())
    expect(r.text).toBe(ai.text)
    expect(audit(db, 'ai_apply_adjustment').requested_values_missing).toEqual(['R$ 38.500,00'])
  })
  it('resposta só com nota não salva versão', async () => {
    const { db, demandId } = seed()
    ai.text = '[NOTA AO REVISOR: nada a fazer]'; ai.truncated = false
    await expect(produceInitialDraft(db as never, demandId, uid())).rejects.toThrow('não devolveu o texto')
    expect(db.rows('deliveries')).toHaveLength(0)
  })
})
