// Fix de 26/11/2026: prompt de ajuste sem exemplos contaminantes + filtro de recados da IA.
import { describe, it, expect, vi } from 'vitest'
import { FakeDb, uid } from '@/lib/test-utils/fake-supabase'

const ai = vi.hoisted(() => ({
  text: '', truncated: false,
  usage: { input_tokens: 1234, output_tokens: 567, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
  model: 'claude-sonnet-5-20261101',
}))
vi.mock('@/lib/ai/claude', async (original) => ({
  ...(await original<typeof import('@/lib/ai/claude')>()),
  generateWithClaudeDetailed: vi.fn(async () => ({ text: ai.text, truncated: ai.truncated, usage: ai.usage, model: ai.model })),
}))
vi.mock('@/lib/ai/extract-text', () => ({ extractSupportFilesText: async () => '' }))

import { generateWithClaudeDetailed, TRUNCATION_NOTICE } from '@/lib/ai/claude'
import { ADJUST_SYSTEM_PROMPT, DRAFT_SYSTEM_PROMPT, guardAgainstAiNotes, produceAdjustment, produceInitialDraft } from './produce'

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
    // percentual de exemplo é proibido no trecho de CÁLCULO (item 8); os exemplos "15%/1%" da regra
    // anti-invenção vivem depois de REGRAS COMPLEMENTARES e não contaminam a matemática da 8-bis.
    const item8 = ADJUST_SYSTEM_PROMPT.slice(
      ADJUST_SYSTEM_PROMPT.indexOf('8. PERCENTUAIS'), ADJUST_SYSTEM_PROMPT.indexOf('REGRAS COMPLEMENTARES'))
    expect(item8).not.toMatch(/\d\s*%/)
    expect(ADJUST_SYSTEM_PROMPT.indexOf('8. PERCENTUAIS')).toBeLessThan(ADJUST_SYSTEM_PROMPT.indexOf('REGRAS COMPLEMENTARES'))
  })
})

// Fix A (28/11): IPCA supletivo (Lei 14.905/2024) no DRAFT; Fix B: anti-invenção de cláusulas/leis/julgados nos dois.
describe('FIX A — IPCA supletivo no DRAFT_SYSTEM_PROMPT', () => {
  it('manda usar IPCA como supletivo, com fundamentação do art. 389 CC (Lei 14.905/2024), respeitando índice do briefing', () => {
    expect(DRAFT_SYSTEM_PROMPT).toContain('ÍNDICE DE CORREÇÃO SUPLETIVO')
    expect(DRAFT_SYSTEM_PROMPT).toContain('IPCA')
    expect(DRAFT_SYSTEM_PROMPT).toContain('art. 389 do Código Civil')
    expect(DRAFT_SYSTEM_PROMPT).toContain('Lei nº 14.905/2024')
    expect(DRAFT_SYSTEM_PROMPT).toMatch(/supletivo/i)
    // só supletivo: se o briefing trouxer outro índice, respeita
    expect(DRAFT_SYSTEM_PROMPT).toMatch(/INPC|IGP-M/)
  })
})

describe('FIX B — anti-invenção nos dois prompts (DRAFT + ADJUST)', () => {
  it('ambos proíbem inventar cláusula/pactuação/lei/julgado e mandam usar o marcador [A COMPLETAR: ...]', () => {
    for (const p of [DRAFT_SYSTEM_PROMPT, ADJUST_SYSTEM_PROMPT]) {
      expect(p).toContain('ANTI-INVENÇÃO DE FONTES CONTRATUAIS E LEGAIS')
      expect(p).toContain('[A COMPLETAR: informação não localizada no briefing')
      expect(p).toMatch(/[Cc]láusula contratual numerada/)
      expect(p).toMatch(/[Jj]ulgados, súmulas/)
      expect(p).toContain('Esta regra é INVIOLÁVEL')
    }
  })
  it('o filtro preserva o marcador [A COMPLETAR: ...] detalhado — a lacuna visível precisa chegar à peça', () => {
    const marker = '[A COMPLETAR: informação não localizada no briefing. Favor anexar o contrato integralmente para confirmar o número da cláusula antes do protocolo.]'
    const t = `multa contratual de 15% ${marker}`
    expect(guardAgainstAiNotes(t)).toEqual({ text: t, removed: [] })
  })
})

// Task #27 (05/12): Regras E, I, J + Glossário ditados pelo Dr. Gabriel na sessão #1 do Jurista Treinador.
describe('Task #27 — Regra E (aterrissagem de conceitos indeterminados) nos dois prompts', () => {
  it('ambos exigem aterrissar conceito indeterminado em fato concreto do briefing (fundamento 489 §1º CPC + 20 LINDB)', () => {
    for (const p of [DRAFT_SYSTEM_PROMPT, ADJUST_SYSTEM_PROMPT]) {
      expect(p).toContain('ATERRISSAGEM OBRIGATÓRIA DE CONCEITOS JURÍDICOS INDETERMINADOS')
      expect(p).toMatch(/boa-fé objetiva[\s\S]*função social[\s\S]*dignidade/)
      expect(p).toContain('PROIBIDO: invocar conceito indeterminado em abstrato')
      expect(p).toMatch(/OBRIGATÓRIO: conectar o conceito a elemento fático concreto/)
      expect(p).toContain('data, prova, comportamento, documento, conduta específica')
    }
  })
})

describe('Task #27 — Regra I (ordem de verificação do regime jurídico) nos dois prompts', () => {
  it('ambos trazem os 4 passos: regime → CF → lei especial → CC subsidiário, com leis especiais citadas', () => {
    for (const p of [DRAFT_SYSTEM_PROMPT, ADJUST_SYSTEM_PROMPT]) {
      expect(p).toContain('ORDEM OBRIGATÓRIA DE VERIFICAÇÃO DO REGIME JURÍDICO APLICÁVEL')
      expect(p).toMatch(/1\. IDENTIFICAR REGIME JURÍDICO/)
      expect(p).toMatch(/2\. CHECAR INCIDÊNCIA DA CONSTITUIÇÃO FEDERAL/)
      expect(p).toMatch(/3\. VERIFICAR LEI ESPECIAL APLICÁVEL/)
      expect(p).toMatch(/4\. APLICAR CÓDIGO CIVIL EM PONTOS GERAIS OU SUBSIDIÁRIOS/)
      // leis especiais exemplificadas
      expect(p).toMatch(/CDC.*8\.078/)
      expect(p).toMatch(/ECA.*8\.069/)
      expect(p).toMatch(/LBI.*13\.146/)
      expect(p).toMatch(/Lei de Locações.*8\.245/)
      expect(p).toMatch(/Estatuto do Idoso.*10\.741/)
      expect(p).toContain('uma lei por TESE')
    }
  })
})

describe('Task #27 — Regra J (roteiro de conflito entre normas) nos dois prompts', () => {
  it('ambos trazem as 4 etapas + presunção pró-especial-anterior + proibição do aforismo automático', () => {
    for (const p of [DRAFT_SYSTEM_PROMPT, ADJUST_SYSTEM_PROMPT]) {
      expect(p).toContain('ROTEIRO OBRIGATÓRIO DE CONFLITO ENTRE NORMAS')
      expect(p).toMatch(/1\. IDENTIFICAÇÃO DO VÍNCULO/)
      expect(p).toMatch(/2\. REVOGAÇÃO EXPRESSA OU INTEGRAL/)
      expect(p).toMatch(/3\. COMPATIBILIDADE E ESPECIALIDADE/)
      expect(p).toMatch(/4\. FINALIDADE, EFEITOS E COERÊNCIA/)
      expect(p).toContain('INCIDENTE DE INCONSTITUCIONALIDADE')
      expect(p).toContain('lex posterior derogat')
      expect(p).toMatch(/especial anterior PERMANECE EM VIGOR/)
      expect(p).toMatch(/NÃO HÁ hierarquia/)
    }
  })
})

describe('Task #27 — Glossário técnico (subsidiário vs supletivo vs subsidiariedade)', () => {
  it('ambos trazem as 4 definições e a regra dura de não-sinônimo', () => {
    for (const p of [DRAFT_SYSTEM_PROMPT, ADJUST_SYSTEM_PROMPT]) {
      expect(p).toContain('GLOSSÁRIO JURÍDICO TÉCNICO')
      expect(p).toContain('PEDIDO PRINCIPAL')
      expect(p).toContain('PEDIDO SUBSIDIÁRIO')
      expect(p).toContain('APLICAÇÃO SUPLETIVA')
      expect(p).toContain('SUBSIDIARIEDADE (das fontes)')
      expect(p).toMatch(/NÃO são sinônimos/)
      expect(p).toMatch(/JAMAIS usar\s+"subsidiário" para significar "complementar/)
    }
  })
})

// Regressão: as novas regras não podem contaminar o teste da 8-bis (item 8 proíbe percentual até REGRAS COMPLEMENTARES).
describe('Task #27 — regressão: novas regras ficam depois de REGRAS COMPLEMENTARES no ADJUST', () => {
  it('Regras E/I/J/Glossário não aparecem no slice do item 8 (antes de REGRAS COMPLEMENTARES)', () => {
    const item8 = ADJUST_SYSTEM_PROMPT.slice(
      ADJUST_SYSTEM_PROMPT.indexOf('8. PERCENTUAIS'), ADJUST_SYSTEM_PROMPT.indexOf('REGRAS COMPLEMENTARES'))
    expect(item8).not.toContain('ATERRISSAGEM')
    expect(item8).not.toContain('REGIME JURÍDICO')
    expect(item8).not.toContain('CONFLITO ENTRE NORMAS')
    expect(item8).not.toContain('GLOSSÁRIO')
  })
})

// Task #29 (08/12/2026): Regras K-R ditadas pelo Dr. Gabriel na sessão #2 do Jurista Treinador,
// com ajustes na L (distinguir Súmula Vinculante stricto sensu de observância obrigatória do art. 927 IV CPC),
// na O (incluir art. 7º caput CDC) e na P (incluir art. 8º CPC junto ao art. 20 LINDB).

describe('Task #29 — Regra K (precedente ≠ jurisprudência) nos dois prompts', () => {
  it('ambos distinguem jurisprudência de precedente e exigem ratio decidendi + distinguishing/overriding', () => {
    for (const p of [DRAFT_SYSTEM_PROMPT, ADJUST_SYSTEM_PROMPT]) {
      expect(p).toContain('PRECEDENTE NÃO É SINÔNIMO DE JURISPRUDÊNCIA')
      expect(p).toMatch(/RATIO DECIDENDI/)
      expect(p).toMatch(/OBITER DICTUM/)
      expect(p).toMatch(/DISTINGUISHING/)
      expect(p).toMatch(/OVERRIDING/)
      expect(p).toMatch(/art\. 927 CPC/)
      expect(p).toMatch(/art\. 926 CPC/)
    }
  })
})

describe('Task #29 — Regra L (Súmula Vinculante STF x observância obrigatória art. 927 IV CPC)', () => {
  it('ambos trazem a distinção corrigida pelo Dr. Gabriel: STJ/TST NÃO são meramente persuasivas', () => {
    for (const p of [DRAFT_SYSTEM_PROMPT, ADJUST_SYSTEM_PROMPT]) {
      expect(p).toContain('SÚMULA VINCULANTE (STF) vs SÚMULAS DE OBSERVÂNCIA OBRIGATÓRIA')
      expect(p).toMatch(/art\. 103-A CF/)
      expect(p).toMatch(/Lei 11\.417\/2006/)
      expect(p).toMatch(/ERGA OMNES/)
      expect(p).toMatch(/RECLAMAÇÃO/)
      expect(p).toMatch(/art\. 927,?\s*IV,?\s*(do\s*)?CPC/)
      expect(p).toMatch(/OBSERVÂNCIA OBRIGATÓRIA/)
      expect(p).toMatch(/NÃO são meramente persuasivas/)
    }
  })
})

describe('Task #29 — Regra M (checklist de auditoria sumular, 6 etapas)', () => {
  it('ambos trazem as 6 etapas da auditoria sumular', () => {
    for (const p of [DRAFT_SYSTEM_PROMPT, ADJUST_SYSTEM_PROMPT]) {
      expect(p).toContain('CHECKLIST OBRIGATÓRIO DE AUDITORIA SUMULAR')
      expect(p).toMatch(/1\. IDENTIFICAÇÃO EXATA E VIGÊNCIA/)
      expect(p).toMatch(/2\. NATUREZA E EFICÁCIA NORMATIVA/)
      expect(p).toMatch(/3\. SUBSUNÇÃO FÁTICA/)
      expect(p).toMatch(/4\. VERIFICAÇÃO DE DISTINGUISHING OU OVERRIDING/)
      expect(p).toMatch(/5\. COERÊNCIA COM A FUNDAMENTAÇÃO DO CPC/)
      expect(p).toMatch(/6\. FINALIDADE NORMATIVA/)
      expect(p).toMatch(/art\. 489 §1º V\/VI CPC/)
    }
  })
})

describe('Task #29 — Regra N (negócios jurídicos, arts. 112-114 CC)', () => {
  it('ambos trazem os três artigos com explicação e vedação a vontade oculta', () => {
    for (const p of [DRAFT_SYSTEM_PROMPT, ADJUST_SYSTEM_PROMPT]) {
      expect(p).toContain('HERMENÊUTICA DE NEGÓCIOS JURÍDICOS')
      expect(p).toMatch(/ART\. 112 CC/)
      expect(p).toMatch(/ART\. 113 CC/)
      expect(p).toMatch(/ART\. 114 CC/)
      expect(p).toMatch(/INTENÇÃO CONSUBSTANCIADA/)
      expect(p).toMatch(/BOA-FÉ OBJETIVA/)
      expect(p).toMatch(/INTERPRETAÇÃO ESTRITA/)
      expect(p).toMatch(/Lei 13\.874\/2019/)
    }
  })
})

describe('Task #29 — Regra O (Diálogo das Fontes) inclui art. 7º caput CDC', () => {
  it('ambos trazem as 3 modalidades, a prevalência protetiva e a âncora art. 7º caput CDC', () => {
    for (const p of [DRAFT_SYSTEM_PROMPT, ADJUST_SYSTEM_PROMPT]) {
      expect(p).toContain('DIÁLOGO DAS FONTES (CC + CDC)')
      expect(p).toMatch(/art\. 7º,?\s*caput,?\s*(do\s*)?CDC/)
      expect(p).toMatch(/DIÁLOGO DE COERÊNCIA/)
      expect(p).toMatch(/DIÁLOGO DE COMPLEMENTARIDADE/)
      expect(p).toMatch(/DIÁLOGO DE ADAPTAÇÃO/)
      expect(p).toMatch(/art\. 47 CDC/)
      expect(p).toMatch(/art\. 51 CDC/)
      expect(p).toMatch(/art\. 54 CDC/)
      expect(p).toMatch(/Jayme/)
      expect(p).toMatch(/Lima Marques/)
    }
  })
})

describe('Task #29 — Regra P (Proporcionalidade) inclui art. 8º CPC + art. 20 LINDB', () => {
  it('ambos trazem os 3 subprincípios de Alexy com âncora no art. 8º CPC e art. 20 LINDB', () => {
    for (const p of [DRAFT_SYSTEM_PROMPT, ADJUST_SYSTEM_PROMPT]) {
      expect(p).toContain('PROPORCIONALIDADE (Alexy)')
      expect(p).toMatch(/art\. 8º (do )?CPC/)
      expect(p).toMatch(/art\. 20 (da )?LINDB/)
      expect(p).toMatch(/1\. ADEQUAÇÃO/)
      expect(p).toMatch(/2\. NECESSIDADE/)
      expect(p).toMatch(/3\. PROPORCIONALIDADE EM SENTIDO ESTRITO/)
      expect(p).toMatch(/mandados de otimização/)
    }
  })
})

describe('Task #29 — Regra Q (extensiva ≠ restritiva ≠ analogia)', () => {
  it('ambos trazem os três institutos com a lacuna como pressuposto da analogia (art. 4º LINDB)', () => {
    for (const p of [DRAFT_SYSTEM_PROMPT, ADJUST_SYSTEM_PROMPT]) {
      expect(p).toContain('EXTENSIVA ≠ RESTRITIVA ≠ ANALOGIA')
      expect(p).toMatch(/INTERPRETAÇÃO EXTENSIVA/)
      expect(p).toMatch(/INTERPRETAÇÃO RESTRITIVA/)
      expect(p).toMatch(/ANALOGIA/)
      expect(p).toMatch(/art\. 4º LINDB/)
      expect(p).toMatch(/in malam partem/)
    }
  })
})

describe('Task #29 — Regra R (transição + modulação de efeitos)', () => {
  it('ambos trazem arts. 21 e 23 LINDB e art. 927 §3º CPC', () => {
    for (const p of [DRAFT_SYSTEM_PROMPT, ADJUST_SYSTEM_PROMPT]) {
      expect(p).toContain('REGIME DE TRANSIÇÃO + MODULAÇÃO DE EFEITOS')
      expect(p).toMatch(/ART\. 21 LINDB/)
      expect(p).toMatch(/ART\. 23 LINDB/)
      expect(p).toMatch(/art\. 927 §3º CPC/)
      expect(p).toMatch(/REGIME DE TRANSIÇÃO/)
      expect(p).toMatch(/MODULAÇÃO DE EFEITOS/)
    }
  })
})

describe('Task #29 — regressão: Regras K-R ficam depois de REGRAS COMPLEMENTARES no ADJUST (não contaminam a 8-bis)', () => {
  it('nenhum título das Regras K-R aparece no slice do item 8', () => {
    const item8 = ADJUST_SYSTEM_PROMPT.slice(
      ADJUST_SYSTEM_PROMPT.indexOf('8. PERCENTUAIS'), ADJUST_SYSTEM_PROMPT.indexOf('REGRAS COMPLEMENTARES'))
    expect(item8).not.toContain('PRECEDENTE NÃO É SINÔNIMO')
    expect(item8).not.toContain('SÚMULA VINCULANTE')
    expect(item8).not.toContain('AUDITORIA SUMULAR')
    expect(item8).not.toContain('NEGÓCIOS JURÍDICOS')
    expect(item8).not.toContain('DIÁLOGO DAS FONTES')
    expect(item8).not.toContain('PROPORCIONALIDADE')
    expect(item8).not.toContain('EXTENSIVA ≠ RESTRITIVA')
    expect(item8).not.toContain('REGIME DE TRANSIÇÃO')
  })
})

describe('Task #31 — Regra S (triagem de via processual, art. 784 CPC)', () => {
  it('ambos exigem verificação prévia de título executivo extrajudicial antes de cobrança', () => {
    for (const p of [DRAFT_SYSTEM_PROMPT, ADJUST_SYSTEM_PROMPT]) {
      expect(p).toContain('TRIAGEM OBRIGATÓRIA DE VIA PROCESSUAL')
      expect(p).toMatch(/art\. 784 CPC/)
      expect(p).toMatch(/TÍTULO EXECUTIVO EXTRAJUDICIAL/)
      expect(p).toMatch(/EXECUÇÃO DE TÍTULO EXTRAJUDICIAL/)
      expect(p).toMatch(/AÇÃO MONITÓRIA/)
      expect(p).toMatch(/art\. 700 CPC/)
    }
  })
})

describe('Task #31 — Regra T (competência de foro, árvore CDC → eleição → geral)', () => {
  it('ambos trazem a árvore na ordem obrigatória com âncoras legais', () => {
    for (const p of [DRAFT_SYSTEM_PROMPT, ADJUST_SYSTEM_PROMPT]) {
      expect(p).toContain('COMPETÊNCIA DE FORO NA PETIÇÃO INICIAL')
      expect(p).toMatch(/ART\. 101,?\s*I,?\s*(do\s*)?CDC/)
      expect(p).toMatch(/ART\. 63 (do )?CPC/)
      expect(p).toMatch(/ART\. 46 CPC/)
      expect(p).toMatch(/ART\. 47 CPC/)
      expect(p).toMatch(/ART\. 53/)
      expect(p).toMatch(/art\. 64 CPC/)
      expect(p).toMatch(/foro de eleição abusivo/)
    }
  })
})

describe('Task #31 — Regra U (termo inicial dos juros de mora, 3 hipóteses)', () => {
  it('ambos trazem as 3 hipóteses com âncoras CC e Súmula 54 STJ', () => {
    for (const p of [DRAFT_SYSTEM_PROMPT, ADJUST_SYSTEM_PROMPT]) {
      expect(p).toContain('TERMO INICIAL DOS JUROS DE MORA')
      expect(p).toMatch(/ART\. 397,?\s*CAPUT,?\s*CC/)
      expect(p).toMatch(/ART\. 398 CC/)
      expect(p).toMatch(/SÚMULA 54 DO STJ/)
      expect(p).toMatch(/ART\. 405 CC/)
      expect(p).toMatch(/evento danoso/i)
      expect(p).toMatch(/citação inicial/i)
    }
  })
})

describe('Task #31 — regressão: Regras S-U ficam depois de REGRAS COMPLEMENTARES no ADJUST (não contaminam a 8-bis)', () => {
  it('nenhum título das Regras S-U aparece no slice do item 8', () => {
    const item8 = ADJUST_SYSTEM_PROMPT.slice(
      ADJUST_SYSTEM_PROMPT.indexOf('8. PERCENTUAIS'), ADJUST_SYSTEM_PROMPT.indexOf('REGRAS COMPLEMENTARES'))
    expect(item8).not.toContain('TRIAGEM OBRIGATÓRIA DE VIA PROCESSUAL')
    expect(item8).not.toContain('COMPETÊNCIA DE FORO NA PETIÇÃO INICIAL')
    expect(item8).not.toContain('TERMO INICIAL DOS JUROS DE MORA')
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
  it('ajuste envia o briefing à IA, antes da minuta; qualificadores ficam fora da peça por regra', async () => {
    const { db, demandId } = seed()
    Object.assign(db.rows('demands')[0], {
      title: 'Cobrança', objective: 'OBJETIVO-X', facts: 'FATOS-X', strategic_notes: 'juros de mora desde o vencimento',
    })
    const sent = vi.mocked(generateWithClaudeDetailed)
    ai.text = 'MINUTA-BASE'; ai.truncated = false
    await produceInitialDraft(db as never, demandId, uid())
    await produceAdjustment(db as never, demandId, uid())
    const prompt = sent.mock.calls.at(-1)![1]
    for (const piece of ['BRIEFING ORIGINAL DA DEMANDA', 'OBJETIVO-X', 'FATOS-X', 'juros de mora desde o vencimento', 'mudar valor']) {
      expect(prompt).toContain(piece)
    }
    expect(prompt.indexOf('FATOS-X')).toBeLessThan(prompt.indexOf('MINUTA-BASE'))
    expect(ADJUST_SYSTEM_PROMPT).toContain('QUALIFICADORES NÃO ENTRAM NA PEÇA')
    expect(ADJUST_SYSTEM_PROMPT).not.toContain('exatamente como escrito')
  })
  it('resposta só com nota não salva versão', async () => {
    const { db, demandId } = seed()
    ai.text = '[NOTA AO REVISOR: nada a fazer]'; ai.truncated = false
    await expect(produceInitialDraft(db as never, demandId, uid())).rejects.toThrow('não devolveu o texto')
    expect(db.rows('deliveries')).toHaveLength(0)
  })

  // Task #25, Passo 1: tokens reais da Anthropic ficam em audit_logs.new_data.usage,
  // com o nome do modelo efetivo da resposta (não mais hardcoded).
  it('audit_log de rascunho e de ajuste traz usage e model da resposta da IA', async () => {
    const { db, demandId } = seed()
    // Regra A: a IA volta com tags <documento> no 1º tiro — sem retry, usage cai bruto no audit_log.
    ai.text = '<documento>PEÇA 1</documento>\n<notas_ao_advogado></notas_ao_advogado>'; ai.truncated = false
    ai.usage = { input_tokens: 2000, output_tokens: 500, cache_creation_input_tokens: 0, cache_read_input_tokens: 100 }
    ai.model = 'claude-sonnet-5-20261101'
    await produceInitialDraft(db as never, demandId, uid())
    expect(audit(db, 'ai_generate_draft')).toMatchObject({
      model: 'claude-sonnet-5-20261101',
      usage: { input_tokens: 2000, output_tokens: 500, cache_creation_input_tokens: 0, cache_read_input_tokens: 100 },
    })

    ai.text = '<documento>PEÇA 2</documento>\n<notas_ao_advogado></notas_ao_advogado>'; ai.truncated = false
    ai.usage = { input_tokens: 3000, output_tokens: 700, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
    await produceAdjustment(db as never, demandId, uid())
    expect(audit(db, 'ai_apply_adjustment')).toMatchObject({
      model: 'claude-sonnet-5-20261101',
      usage: { input_tokens: 3000, output_tokens: 700, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
    })
  })
})

// Regra 8-bis (27/11): num 2º ajuste, a IA precisa ver os ajustes anteriores já aplicados para não desfazê-los.
// Fonte = audit_logs (action='demand_request_adjustment'), não demand_status_history (tem recados de falha
// com o mesmo new_status). O pedido ATUAL já está gravado quando a produção roda, então é o mais recente: fora do histórico.
describe('histórico de ajustes no prompt (não desfazer ajuste anterior)', () => {
  const sent = vi.mocked(generateWithClaudeDetailed)
  const seedWith = (adjustmentNotes: string) => {
    const demandId = uid()
    const db = new FakeDb({ demands: [{ id: demandId, organization_id: uid(), adjustment_notes: adjustmentNotes }] })
    return { db, demandId }
  }
  const requestRow = (demandId: string, notes: string, created_at: string) => ({
    action: 'demand_request_adjustment', entity: 'demands', entity_id: demandId, new_data: { adjustment_notes: notes }, created_at,
  })

  it('injeta os pedidos anteriores (com data) antes da minuta, sem repetir o pedido atual', async () => {
    const { db, demandId } = seedWith('AJUSTE-ATUAL-V8')
    db.rows('audit_logs').push(
      requestRow(demandId, 'AJUSTE-ANTERIOR-V7', '2026-11-26T10:00:00.000Z'),
      requestRow(demandId, 'AJUSTE-ATUAL-V8', '2026-11-27T10:00:00.000Z'),
    )
    ai.text = 'MINUTA-BASE'; ai.truncated = false
    await produceInitialDraft(db as never, demandId, uid())
    await produceAdjustment(db as never, demandId, uid())
    const prompt = sent.mock.calls.at(-1)![1]
    expect(prompt).toContain('HISTÓRICO DE AJUSTES ANTERIORES')
    expect(prompt).toContain('2026-11-26')
    expect(prompt).toContain('AJUSTE-ANTERIOR-V7')
    // o pedido atual aparece só como novo pedido, nunca dentro do histórico
    expect(prompt.match(/AJUSTE-ATUAL-V8/g)!.length).toBe(1)
    // histórico vem antes da minuta; instrução de não desfazer presente
    expect(prompt.indexOf('AJUSTE-ANTERIOR-V7')).toBeLessThan(prompt.indexOf('MINUTA-BASE'))
    expect(prompt).toMatch(/não desfa|mantenha os ajustes anteriores/i)
  })

  it('sem ajuste anterior (só o pedido atual registrado) não cria bloco de histórico', async () => {
    const { db, demandId } = seedWith('UNICO-AJUSTE')
    db.rows('audit_logs').push(requestRow(demandId, 'UNICO-AJUSTE', '2026-11-27T10:00:00.000Z'))
    ai.text = 'MINUTA-BASE'; ai.truncated = false
    await produceInitialDraft(db as never, demandId, uid())
    await produceAdjustment(db as never, demandId, uid())
    const prompt = sent.mock.calls.at(-1)![1]
    expect(prompt).not.toContain('HISTÓRICO DE AJUSTES ANTERIORES')
  })
})
