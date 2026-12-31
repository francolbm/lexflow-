import { describe, it, expect } from 'vitest'
import {
  canOperate, canReview, canReadDraft, decideFlowAction, decideSupportStatus, timelineIndex, TIMELINE,
  hasOab, needsOab, oabBlocksCreate, decideCreateDemand, NO_OAB_CREATE, NO_OAB_FORWARD, NO_OAB_SIGN, type Actor,
} from './demand-flow'
import { SIGNATURE_DECLARATION, validateOab } from './signature'
import { createSupportToken, verifySupportToken } from './support-mode'
import type { DemandStatus } from './types'

const actor = (over: Partial<Actor> = {}): Actor => ({ staff: false, supportMode: false, orgRole: null, isReviewer: false, isTrainer: false, hasOab: true, ...over })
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

describe('bloqueio sem OAB', () => {
  const semOab = (over: Partial<Actor>) => actor({ ...over, hasOab: false })

  it('hasOab exige número E UF preenchidos (espaços não contam)', () => {
    expect(hasOab({ oab_number: '123456', oab_uf: 'RO' })).toBe(true)
    expect(hasOab({ oab_number: '123456', oab_uf: null })).toBe(false)
    expect(hasOab({ oab_number: '', oab_uf: 'RO' })).toBe(false)
    expect(hasOab({ oab_number: '   ', oab_uf: 'RO' })).toBe(false)
    expect(hasOab({ oab_number: '123456', oab_uf: ' ' })).toBe(false)
    expect(hasOab({})).toBe(false)
    expect(hasOab(null)).toBe(false)
    expect(hasOab(undefined)).toBe(false)
  })

  it('precisa de OAB: dono e advogado; assistente, cliente e equipe PennaJus não', () => {
    expect(needsOab(owner)).toBe(true); expect(needsOab(reviewer)).toBe(true)
    expect([assistant, client, staff, staffSupport, trainer].some(needsOab)).toBe(false)
  })

  it('oabBlocksCreate (botão Nova Solicitação) segue a mesma regra', () => {
    expect(oabBlocksCreate('lawyer', { oab_number: null, oab_uf: null })).toBe(true)
    expect(oabBlocksCreate('admin', { oab_number: '1', oab_uf: null })).toBe(true)
    expect(oabBlocksCreate('lawyer', { oab_number: '123456', oab_uf: 'RO' })).toBe(false)
    expect(oabBlocksCreate('assistant', null)).toBe(false)
    expect(oabBlocksCreate(null, null)).toBe(false)
    expect(oabBlocksCreate(undefined, null)).toBe(false)
  })

  describe('criar demanda', () => {
    it('advogado e dono com OAB criam; assistente cria mesmo sem OAB', () => {
      expect(decideCreateDemand(reviewer)).toEqual({ ok: true })
      expect(decideCreateDemand(owner)).toEqual({ ok: true })
      expect(decideCreateDemand(semOab({ orgRole: 'assistant' }))).toEqual({ ok: true })
    })
    it('advogado ou dono sem OAB: 403 com a mensagem de cadastro', () => {
      expect(decideCreateDemand(semOab({ orgRole: 'lawyer' }))).toEqual({ ok: false, status: 403, error: NO_OAB_CREATE })
      expect(decideCreateDemand(semOab({ orgRole: 'admin' }))).toEqual({ ok: false, status: 403, error: NO_OAB_CREATE })
      expect(decideCreateDemand(semOab({ orgRole: 'admin', isReviewer: true }))).toEqual({ ok: false, status: 403, error: NO_OAB_CREATE })
    })
    it('cliente externo, estranho, equipe e treinador não criam por esta rota (403, papel antes da OAB)', () => {
      for (const a of [client, actor(), staff, staffSupport, trainer]) {
        expect(decideCreateDemand(a)).toMatchObject({ ok: false, status: 403 })
        expect(decideCreateDemand(a)).not.toMatchObject({ error: NO_OAB_CREATE })
      }
    })
  })

  describe('encaminhar ao revisor', () => {
    it('advogado ou dono sem OAB: 403 com a mensagem de cadastro', () => {
      expect(decideFlowAction('forward_to_reviewer', 'in_supervision', semOab({ orgRole: 'lawyer' })))
        .toEqual({ ok: false, status: 403, error: NO_OAB_FORWARD })
      expect(decideFlowAction('forward_to_reviewer', 'in_supervision', semOab({ orgRole: 'admin' })))
        .toEqual({ ok: false, status: 403, error: NO_OAB_FORWARD })
    })
    it('assistente sem OAB e equipe em Modo Suporte seguem encaminhando', () => {
      expect(decideFlowAction('forward_to_reviewer', 'in_supervision', semOab({ orgRole: 'assistant' }))).toEqual({ ok: true, to: 'in_lawyer_review' })
      expect(decideFlowAction('forward_to_reviewer', 'in_supervision', semOab({ staff: true, supportMode: true }))).toEqual({ ok: true, to: 'in_lawyer_review' })
    })
    it('com OAB, advogado e dono encaminham', () => {
      expect(decideFlowAction('forward_to_reviewer', 'in_supervision', owner)).toEqual({ ok: true, to: 'in_lawyer_review' })
      expect(decideFlowAction('forward_to_reviewer', 'in_supervision', lawyerNotReviewer)).toEqual({ ok: true, to: 'in_lawyer_review' })
    })
    it('quem não é operador continua 403 de papel', () => {
      expect(decideFlowAction('forward_to_reviewer', 'in_supervision', semOab({ orgRole: 'client' }))).toMatchObject({ ok: false, status: 403 })
      expect(decideFlowAction('forward_to_reviewer', 'in_supervision', semOab({ orgRole: 'client' }))).not.toMatchObject({ error: NO_OAB_FORWARD })
    })
  })

  describe('assinar', () => {
    it('revisor sem OAB não assina (403), seja advogado ou dono', () => {
      expect(decideFlowAction('sign', 'signature_checkpoint', semOab({ orgRole: 'lawyer', isReviewer: true })))
        .toEqual({ ok: false, status: 403, error: NO_OAB_SIGN })
      expect(decideFlowAction('sign', 'signature_checkpoint', semOab({ orgRole: 'admin', isReviewer: true })))
        .toEqual({ ok: false, status: 403, error: NO_OAB_SIGN })
    })
    it('nem assistente marcado como revisor assina sem OAB', () => {
      expect(decideFlowAction('sign', 'signature_checkpoint', semOab({ orgRole: 'assistant', isReviewer: true })))
        .toEqual({ ok: false, status: 403, error: NO_OAB_SIGN })
    })
    it('revisor com OAB assina normalmente', () => {
      expect(decideFlowAction('sign', 'signature_checkpoint', reviewer)).toEqual({ ok: true, to: 'finalized' })
    })
  })

  it('as outras ações não exigem OAB (gerar, ajustar versão, pedir ajustes, aprovar, voltar)', () => {
    const r = semOab({ orgRole: 'lawyer', isReviewer: true })
    expect(decideFlowAction('generate_draft', 'received', r)).toEqual({ ok: true, to: 'in_ai_production' })
    expect(decideFlowAction('upload_version', 'in_supervision', r)).toEqual({ ok: true, to: 'in_supervision' })
    expect(decideFlowAction('request_adjustment', 'in_lawyer_review', r, 'x')).toEqual({ ok: true, to: 'adjustments_requested' })
    expect(decideFlowAction('approve_for_signing', 'in_lawyer_review', r)).toEqual({ ok: true, to: 'signature_checkpoint' })
    expect(decideFlowAction('return_to_review', 'signature_checkpoint', r)).toEqual({ ok: true, to: 'in_lawyer_review' })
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
