// Regras puras do ciclo da demanda no modelo v2 (self-service): sem servidor nem React.
// IA produz -> assistente supervisiona -> advogado revisor revisa e assina com cerco.
// Quem grava é SEMPRE o servidor (chave de serviço), depois de checar o papel aqui.
import type { DemandStatus, OrgRole } from '@/lib/types'

/** Quem está agindo: membro do escritório (papel + se é revisor) ou equipe PennaJus. */
export interface Actor {
  /** profiles.role admin/operador = equipe PennaJus (Super-Admin) */
  staff: boolean
  /** Modo Suporte ligado (só vale para staff) */
  supportMode: boolean
  /** papel na organização da demanda (null = não é membro) */
  orgRole: OrgRole | null
  /** organization_members.is_reviewer */
  isReviewer: boolean
  /** profiles.role = 'jurista_treinador' — staff restrito que lê peças para treinar o modelo */
  isTrainer: boolean
  /** profiles.oab_number e profiles.oab_uf preenchidos (ver hasOab) */
  hasOab: boolean
}

/** Campos de OAB do perfil (profiles.oab_number / profiles.oab_uf). */
export interface OabFields { oab_number?: string | null; oab_uf?: string | null }
/** OAB cadastrada = número E UF preenchidos. A conferência no CNA fica com validateOab (lib/signature). */
export const hasOab = (p?: OabFields | null) => !!p?.oab_number?.trim() && !!p?.oab_uf?.trim()
/** Quem precisa de OAB para operar: dono e advogado do escritório. Assistente não tem OAB e segue operando;
 *  a equipe PennaJus (Modo Suporte) também não é barrada. */
export const needsOab = (a: Pick<Actor, 'staff' | 'orgRole'>) => !a.staff && (a.orgRole === 'admin' || a.orgRole === 'lawyer')
/** O botão "Nova Solicitação" e a rota de criação usam a mesma regra: a tela e a API nunca discordam. */
export const oabBlocksCreate = (orgRole: OrgRole | null | undefined, profile?: OabFields | null) =>
  needsOab({ staff: false, orgRole: orgRole ?? null }) && !hasOab(profile)

export const NO_OAB_CREATE = 'Cadastre seu número de OAB em Perfil antes de abrir demandas.'
export const NO_OAB_FORWARD = 'Cadastre seu número de OAB em Perfil antes de encaminhar demandas ao Revisor.'
export const NO_OAB_SIGN = 'Cadastre seu número de OAB em Perfil antes de assinar.'

/** Operador do escritório: quem alimenta e supervisiona a IA (dono, advogado, assistente). Cliente externo não. */
export const canOperate = (a: Actor) =>
  (a.staff && a.supportMode) || a.orgRole === 'admin' || a.orgRole === 'lawyer' || a.orgRole === 'assistant'
/** Advogado Revisor: só quem tem is_reviewer, em membro ativo do escritório. */
export const canReview = (a: Actor) => !a.staff && canOperate(a) && a.isReviewer
/** Leitura de rascunho da peça: operadores + Jurista Treinador (que precisa ler para dar parecer). Nunca cobre a versão final. */
export const canReadDraft = (a: Actor) => canOperate(a) || a.isTrainer

export type FlowAction =
  | 'generate_draft'      // gera (ou regera) o rascunho com a IA
  | 'forward_to_reviewer' // assistente encaminha ao revisor
  | 'upload_version'      // assistente ajusta o rascunho (envia versão editada)
  | 'request_adjustment'  // revisor pede ajustes (volta para a IA)
  | 'approve_for_signing' // revisor aprova para o Checkpoint
  | 'return_to_review'    // revisor desfaz o approve_for_signing (peça com lacunas) e volta à revisão
  | 'sign'                // revisor assina (cerco)

export type Decision = { ok: true; to: DemandStatus } | { ok: false; status: number; error: string }

const fail = (status: number, error: string): Decision => ({ ok: false, status, error })

const WRONG_STATUS = 'Esta ação não está disponível no status atual da demanda.'
const NOT_REVIEWER = 'Somente o Advogado Revisor pode executar esta ação.'
const NOT_OPERATOR = 'Somente membros do escritório podem executar esta ação.'

/**
 * Abrir demanda (POST /api/demandas). Só membro operador do escritório (a RLS ainda confere assinatura e cota).
 * Dono ou advogado sem OAB: 403. A equipe PennaJus não abre demanda por esta rota.
 */
export function decideCreateDemand(actor: Actor): { ok: true } | { ok: false; status: number; error: string } {
  if (actor.staff || !canOperate(actor)) return { ok: false, status: 403, error: NOT_OPERATOR }
  if (needsOab(actor) && !actor.hasOab) return { ok: false, status: 403, error: NO_OAB_CREATE }
  return { ok: true }
}

/** Status em que o assistente pode gerar/regerar o rascunho. */
export const GENERATE_FROM: DemandStatus[] = ['received', 'in_supervision', 'adjustments_requested']

/**
 * Decide se a ação é permitida e para qual status a demanda vai.
 * Para 'generate_draft' e 'request_adjustment', `to` é o status do início da produção
 * (a rota termina em 'in_supervision' quando a IA conclui).
 */
export function decideFlowAction(action: FlowAction, status: DemandStatus, actor: Actor, notes?: string | null): Decision {
  const operator = canOperate(actor)
  const reviewer = canReview(actor)

  switch (action) {
    case 'generate_draft':
      if (!operator) return fail(403, NOT_OPERATOR)
      if (!GENERATE_FROM.includes(status)) return fail(409, WRONG_STATUS)
      return { ok: true, to: 'in_ai_production' }

    case 'upload_version':
      if (!operator) return fail(403, NOT_OPERATOR)
      if (status !== 'in_supervision') return fail(409, WRONG_STATUS)
      return { ok: true, to: 'in_supervision' }

    case 'forward_to_reviewer':
      if (!operator) return fail(403, NOT_OPERATOR)
      if (needsOab(actor) && !actor.hasOab) return fail(403, NO_OAB_FORWARD)
      if (status !== 'in_supervision') return fail(409, WRONG_STATUS)
      return { ok: true, to: 'in_lawyer_review' }

    case 'request_adjustment':
      if (!reviewer) return fail(403, NOT_REVIEWER)
      if (status !== 'in_lawyer_review') return fail(409, WRONG_STATUS)
      if (!notes || !notes.trim()) return fail(400, 'Descreva os ajustes necessários.')
      return { ok: true, to: 'adjustments_requested' }

    case 'approve_for_signing':
      if (!reviewer) return fail(403, NOT_REVIEWER)
      if (status !== 'in_lawyer_review') return fail(409, WRONG_STATUS)
      return { ok: true, to: 'signature_checkpoint' }

    case 'return_to_review':
      if (!reviewer) return fail(403, NOT_REVIEWER)
      if (status !== 'signature_checkpoint') return fail(409, WRONG_STATUS)
      return { ok: true, to: 'in_lawyer_review' }

    case 'sign':
      if (!reviewer) return fail(403, NOT_REVIEWER)
      // Sem OAB ninguém assina, seja qual for o papel no escritório
      if (!actor.hasOab) return fail(403, NO_OAB_SIGN)
      if (status !== 'signature_checkpoint') return fail(409, WRONG_STATUS)
      return { ok: true, to: 'finalized' }
  }
}

/** Modo Suporte: transições livres entre estes status do fluxo v2 (+ arquivar). Nunca 'finalized' (exige assinatura). */
export const SUPPORT_STATUSES: DemandStatus[] = [
  'received', 'in_ai_production', 'in_supervision', 'in_lawyer_review',
  'adjustments_requested', 'signature_checkpoint', 'archived',
]

export function decideSupportStatus(current: DemandStatus, to: DemandStatus, actor: Actor, reason: string | null): Decision {
  if (!actor.staff) return fail(403, 'Acesso negado')
  if (!actor.supportMode) return fail(403, 'Ative o Modo Suporte para intervir.')
  if (!reason || !reason.trim()) return fail(400, 'Informe o motivo da intervenção.')
  if (to === 'finalized') return fail(409, 'Finalizar exige a assinatura do Advogado Revisor.')
  if (!SUPPORT_STATUSES.includes(to) || to === current) return fail(409, 'Transição de status não permitida.')
  return { ok: true, to }
}

/** Posição do status na linha do tempo exibida (ajustes voltam para a produção da IA). */
export const TIMELINE: DemandStatus[] = [
  'received', 'in_ai_production', 'in_supervision', 'in_lawyer_review', 'signature_checkpoint', 'finalized',
]
export function timelineIndex(status: DemandStatus): number {
  if (status === 'adjustments_requested') return TIMELINE.indexOf('in_ai_production')
  return TIMELINE.indexOf(status)
}
