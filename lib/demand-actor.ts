// Resolve QUEM está agindo sobre uma demanda (membro/papel/revisor ou equipe PennaJus em Modo Suporte).
// Usado por todas as rotas do ciclo; a decisão em si fica em lib/demand-flow (pura e testada).
import { cookies } from 'next/headers'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { isPlatformStaff, isLegalTrainer, type DemandStatus, type OrgRole } from '@/lib/types'
import { SUPPORT_COOKIE, verifySupportToken, type SupportSession } from '@/lib/support-mode'
import { hasOab, type Actor } from '@/lib/demand-flow'

export interface DemandContext {
  user: { id: string }
  db: ReturnType<typeof createServiceClient>
  demand: { id: string; status: DemandStatus; organization_id: string; adjustment_notes: string | null }
  actor: Actor
  support: SupportSession | null
}

export type ContextResult = { ok: true; ctx: DemandContext } | { ok: false; status: number; error: string }

export async function loadDemandContext(demandId: string): Promise<ContextResult> {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, status: 401, error: 'Não autenticado' }

  const db = createServiceClient()
  const { data: demand } = await db.from('demands')
    .select('id, status, organization_id, adjustment_notes').eq('id', demandId).maybeSingle()
  if (!demand) return { ok: false, status: 404, error: 'Demanda não encontrada' }

  const { data: profile } = await supabase.from('profiles').select('role, oab_number, oab_uf').eq('id', user.id).single()
  const staff = isPlatformStaff(profile?.role)
  const isTrainer = isLegalTrainer(profile?.role)
  const support = staff ? verifySupportToken(cookies().get(SUPPORT_COOKIE)?.value, user.id) : null

  const { data: member } = await db.from('organization_members').select('role, is_reviewer')
    .eq('organization_id', demand.organization_id).eq('user_id', user.id).eq('status', 'active').maybeSingle()

  // Quem não é da equipe (staff pleno ou trainer) nem do escritório nem enxerga que a demanda existe
  if (!staff && !isTrainer && !member) return { ok: false, status: 404, error: 'Demanda não encontrada' }

  return {
    ok: true,
    ctx: {
      user: { id: user.id }, db,
      demand: demand as DemandContext['demand'],
      actor: {
        staff, supportMode: !!support,
        orgRole: (member?.role as OrgRole | undefined) ?? null,
        isReviewer: !!member?.is_reviewer,
        isTrainer,
        hasOab: hasOab(profile),
      },
      support,
    },
  }
}

/** IP e user-agent para a trilha da assinatura. */
export function requestOrigin(headers: Headers) {
  const fwd = headers.get('x-forwarded-for')
  return { ip: (fwd ? fwd.split(',')[0].trim() : headers.get('x-real-ip')) || null, userAgent: headers.get('user-agent') }
}

/**
 * Troca o status com concorrência otimista (só muda se ainda for o status lido) e grava histórico + audit_log.
 * Devolve null se outra pessoa mudou antes (a rota responde 409).
 */
export async function changeStatus(
  ctx: DemandContext, to: DemandStatus,
  opts: { extra?: Record<string, unknown>; notes?: string | null; auditAction: string; auditNew?: Record<string, unknown>; from?: DemandStatus },
): Promise<boolean> {
  const from = opts.from ?? ctx.demand.status
  const { data: upd, error } = await ctx.db.from('demands').update({ status: to, ...(opts.extra ?? {}) })
    .eq('id', ctx.demand.id).eq('status', from).select('id')
  if (error) throw new Error('Erro ao atualizar a demanda: ' + error.message)
  if (!upd?.length) return false
  await ctx.db.from('demand_status_history').insert({
    demand_id: ctx.demand.id, organization_id: ctx.demand.organization_id, changed_by: ctx.user.id,
    previous_status: from, new_status: to, notes: opts.notes ?? null,
  })
  await ctx.db.from('audit_logs').insert({
    organization_id: ctx.demand.organization_id, user_id: ctx.user.id, action: opts.auditAction, entity: 'demands',
    entity_id: ctx.demand.id, previous_data: { status: from },
    new_data: { status: to, ...(ctx.support ? { support_mode: true, support_reason: ctx.support.reason } : {}), ...(opts.auditNew ?? {}) },
  })
  return true
}
