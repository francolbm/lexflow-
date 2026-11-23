import { NextRequest, NextResponse } from 'next/server'
import { changeStatus, loadDemandContext } from '@/lib/demand-actor'
import { decideSupportStatus } from '@/lib/demand-flow'
import type { DemandStatus } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// POST /api/demands/[id]/support-action: intervenção da equipe PennaJus, SÓ com o Modo Suporte ligado.
// O motivo informado ao ligar o modo vai em todo audit_log. Não assina nem finaliza (isso é do Revisor).
//  { action: 'status', newStatus, notes? }  |  { action: 'nota', body }
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const loaded = await loadDemandContext(params.id)
  if (!loaded.ok) return NextResponse.json({ error: loaded.error }, { status: loaded.status })
  const { ctx } = loaded

  if (!ctx.actor.staff) return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
  if (!ctx.actor.supportMode || !ctx.support) return NextResponse.json({ error: 'Ative o Modo Suporte para intervir.' }, { status: 403 })

  const body = await request.json().catch(() => null) as Record<string, unknown> | null
  const action = typeof body?.action === 'string' ? body.action : ''

  if (action === 'status') {
    const to = body?.newStatus as DemandStatus
    const d = decideSupportStatus(ctx.demand.status, to, ctx.actor, ctx.support.reason)
    if (!d.ok) return NextResponse.json({ error: d.error }, { status: d.status })
    const notes = typeof body?.notes === 'string' && body.notes.trim() ? body.notes.trim() : null
    const ok = await changeStatus(ctx, d.to, { notes: `[Suporte] ${ctx.support.reason}${notes ? ' — ' + notes : ''}`, auditAction: 'support_status_update', auditNew: { notes } })
    if (!ok) return NextResponse.json({ error: 'A demanda mudou de status enquanto você agia. Recarregue a página.' }, { status: 409 })
    return NextResponse.json({ success: true, status: d.to })
  }

  if (action === 'nota') {
    const text = typeof body?.body === 'string' ? body.body.trim() : ''
    if (!text) return NextResponse.json({ error: 'Escreva a nota.' }, { status: 400 })
    const { error } = await ctx.db.from('comments').insert({
      demand_id: ctx.demand.id, organization_id: ctx.demand.organization_id, author_user_id: ctx.user.id, body: text, internal_only: true,
    })
    if (error) return NextResponse.json({ error: 'Erro ao salvar a nota: ' + error.message }, { status: 500 })
    await ctx.db.from('audit_logs').insert({
      organization_id: ctx.demand.organization_id, user_id: ctx.user.id, action: 'support_note', entity: 'demands', entity_id: ctx.demand.id,
      new_data: { support_mode: true, support_reason: ctx.support.reason },
    })
    return NextResponse.json({ success: true })
  }

  return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 })
}
