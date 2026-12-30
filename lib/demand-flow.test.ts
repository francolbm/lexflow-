import { describe, it, expect } from 'vitest'
import { canOperate, canReview, canReadDraft, decideFlowAction, decideSupportStatus, timelineIndex, TIMELINE, type Actor } from './demand-flow'
import { SIGNATURE_DECLARATION, validateOab } from './signature'
import { createSupportToken, verifySupportToken } from './support-mode'
import type { DemandStatus } from './types'

const actor = (over: Partial<Actor> = {}): Actor => ({ staff: false, supportMode: false, orgRole: null, isReviewer: false, isTrainer: false, ...over })
const assistant = actor({ orgRole: 'assistant' })
const owner = actor({ orgRole: 'admin' })
const ownerReviewer = actor({ orgRole: 'admin', isReviewer: true })
const reviewer = actor({ orgRole: 'lawyer', isReviewer: true })
const lawyerNotReviewer = actor({ orgRole: 'lawyer' })
const client = actor({ orgRole: 'client' })
const staff = actor({ staff: true })
const staffSupport = actor({ staff: true, supportMode: true })
const trainer = actor({ isTrainer: true })

describe('papéis', () => {
  it('operador = dono, advogado, assistente; cliente externo e estranho não', () => {
    expect([assistant, owner, reviewer].every(canOperate)).toBe(true)
    expect([client, actor(), staff, trainer].some(canOperate)).toBe(false)
  })
  it('revisor exige is_reviewer; dono só se acumular; staff nunca', () => {
    expect(canReview(reviewer)).toBe(true); expect(canReview(ownerReviewer)).toBe(true)
    expect([assistant, owner, lawyerNotReviewer, staff, staffSupport, trainer].some(canReview)).toBe(false)
  })
  it('staff em Modo Suporte opera, mas não revisa', () => {
    expect(canOperate(staffSupport)).toBe(true); expect(canOperate(staff)).toBe(false)
  })
  it('canReadDraft libera operadores + Jurista Treinador; cliente externo e estranho não', () => {
    expect([assistant, owner, reviewer, staffSupport, trainer].every(canReadDraft)).toBe(true)
    expect([client, actor(), staff].some(canReadDraft)).toBe(false)
  })
})

describe('decideFlowAction', () => {
  it.each(['received', 'in_supervision', 'adjustments_requested'] as DemandStatus[])('gerar rascunho a partir de %s -> Em Produção IA', (s) => {
    expect(decideFlowAction('generate_draft', s, assistant)).toEqual({ ok: true, to: 'in_ai_production' })
  })
  it.each(['in_ai_production', 'in_lawyer_review', 'signature_checkpoint', 'finalized'] as DemandStatus[])('gerar rascunho em %s -> 409', (s) => {
    expect(decideFlowAction('generate_draft', s, assistant)).toMatchObject({ ok: false, status: 409 })
  })
  it('estranho e cliente externo não geram (403)', () => {
    expect(decideFlowAction('generate_draft', 'received', client)).toMatchObject({ ok: false, status: 403 })
    expect(decideFlowAction('generate_draft', 'received', staff)).toMatchObject({ ok: false, status: 403 })
  })
  it('encaminhar só de Em Supervisão', () => {
    expect(decideFlowAction('forward_to_reviewer', 'in_supervision', assistant)).toEqual({ ok: true, to: 'in_lawyer_review' })
    expect(decideFlowAction('forward_to_reviewer', 'received', assistant)).toMatchObject({ ok: false, status: 409 })
  })
  it('pedir ajustes: revisor, em revisão, com texto', () => {
    expect(decideFlowAction('request_adjustment', 'in_lawyer_review', reviewer, 'x')).toEqual({ ok: true, to: 'adjustments_requested' })
    expect(decideFlowAction('request_adjustment', 'in_lawyer_review', reviewer, ' ')).toMatchObject({ ok: false, status: 400 })
    expect(decideFlowAction('request_adjustment', 'in_lawyer_review', assistant, 'x')).toMatchObject({ ok: false, status: 403 })
    expect(decideFlowAction('request_adjustment', 'in_supervision', reviewer, 'x')).toMatchObject({ ok: false, status: 409 })
  })
  it('aprovar para assinatura e assinar: só revisor, no status certo', () => {
    expect(decideFlowAction('approve_for_signing', 'in_lawyer_review', ownerReviewer)).toEqual({ ok: true, to: 'signature_checkpoint' })
    expect(decideFlowAction('approve_for_signing', 'in_lawyer_review', owner)).toMatchObject({ ok: false, status: 403 })
    expect(decideFlowAction('sign', 'signature_checkpoint', reviewer)).toEqual({ ok: true, to: 'finalized' })
    expect(decideFlowAction('sign', 'signature_checkpoint', lawyerNotReviewer)).toMatchObject({ ok: false, status: 403 })
    expect(decideFlowAction('sign', 'in_lawyer_review', reviewer)).toMatchObject({ ok: false, status: 409 })
    expect(decideFlowAction('sign', 'signature_checkpoint', staffSupport)).toMatchObject({ ok: false, status: 403 })
  })
  // Task #18 Fase D: botão "Voltar para revisão" dentro do IncompleteDraftBanner.
  // O revisor desfaz o approve_for_signing quando a peça tem lacunas: volta ao in_lawyer_review para
  // usar o "Pedir ajuste à IA" do painel do revisor (que só existe nesse status).
  it('voltar para revisão: só revisor, só do signature_checkpoint, destino in_lawyer_review', () => {
    expect(decideFlowAction('return_to_review', 'signature_checkpoint', reviewer)).toEqual({ ok: true, to: 'in_lawyer_review' })
    expect(decideFlowAction('return_to_review', 'signature_checkpoint', ownerReviewer)).toEqual({ ok: true, to: 'in_lawyer_review' })
    expect(decideFlowAction('return_to_review', 'signature_checkpoint', owner)).toMatchObject({ ok: false, status: 403 })
    expect(decideFlowAction('return_to_review', 'signature_checkpoint', assistant)).toMatchObject({ ok: false, status: 403 })
    expect(decideFlowAction('return_to_review', 'signature_checkpoint', lawyerNotReviewer)).toMatchObject({ ok: false, status: 403 })
    expect(decideFlowAction('return_to_review', 'signature_checkpoint', staffSupport)).toMatchObject({ ok: false, status: 403 })
    for (const s of ['in_lawyer_review', 'in_supervision', 'finalized', 'received'] as DemandStatus[]) {
      expect(decideFlowAction('return_to_review', s, reviewer)).toMatchObject({ ok: false, status: 409 })
    }
  })
})

describe('decideSupportStatus', () => {
  it('exige staff + Modo Suporte + motivo', () => {
    expect(decideSupportStatus('received', 'in_supervision', assistant, 'm')).toMatchObject({ ok: false, status: 403 })
    expect(decideSupportStatus('received', 'in_supervision', staff, 'm')).toMatchObject({ ok: false, status: 403 })
    expect(decideSupportStatus('received', 'in_supervision', staffSupport, '')).toMatchObject({ ok: false, status: 400 })
    expect(decideSupportStatus('received', 'in_supervision', staffSupport, 'motivo')).toEqual({ ok: true, to: 'in_supervision' })
  })
  it('nunca finaliza e não repete o mesmo status', () => {
    expect(decideSupportStatus('signature_checkpoint', 'finalized', staffSupport, 'motivo')).toMatchObject({ ok: false, status: 409 })
    expect(decideSupportStatus('received', 'received', staffSupport, 'motivo')).toMatchObject({ ok: false, status: 409 })
  })
})

describe('linha do tempo', () => {
  it('ajustes voltam para a produção da IA', () => {
    expect(timelineIndex('adjustments_requested')).toBe(TIMELINE.indexOf('in_ai_production'))
    expect(timelineIndex('finalized')).toBe(TIMELINE.length - 1)
  })
})

describe('cerco da assinatura', () => {
  it('declaração é o texto exato do modelo v2', () => {
    expect(SIGNATURE_DECLARATION).toBe(
      'Declaro que revisei integralmente o conteúdo desta peça, verifiquei citações, jurisprudência e fundamentação, ' +
      'e assumo responsabilidade técnica pelo documento que assino. Entendo que o PennaJus é ferramenta de apoio e que ' +
      'a palavra final é minha, como advogado inscrito na OAB.')
  })
  it('validação de OAB é stub: sempre válida, marcada como stub', async () => {
    const v = await validateOab({ number: '1', uf: 'SP' })
    expect(v).toMatchObject({ valid: true, source: 'stub' })
  })
})

describe('token do Modo Suporte', () => {
  it('ida e volta, expiração, usuário errado e adulteração', () => {
    const t = createSupportToken('u1', 'motivo qualquer', 1_000)
    expect(verifySupportToken(t, 'u1', 2_000)?.reason).toBe('motivo qualquer')
    expect(verifySupportToken(t, 'u2', 2_000)).toBeNull()
    expect(verifySupportToken(t, 'u1', 1_000 + 3_600_001)).toBeNull()
    expect(verifySupportToken(t + 'x', 'u1', 2_000)).toBeNull()
    expect(verifySupportToken('lixo', 'u1')).toBeNull()
    expect(verifySupportToken(undefined, 'u1')).toBeNull()
  })
})
