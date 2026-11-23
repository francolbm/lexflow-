import { NextRequest, NextResponse } from 'next/server'
import { changeStatus, loadDemandContext } from '@/lib/demand-actor'
import { decideFlowAction } from '@/lib/demand-flow'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// POST /api/demands/[id]/forward-to-reviewer: o assistente (ou dono/advogado) encaminha o rascunho supervisionado ao Revisor.
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const loaded = await loadDemandContext(params.id)
  if (!loaded.ok) return NextResponse.json({ error: loaded.error }, { status: loaded.status })
  const { ctx } = loaded

  const d = decideFlowAction('forward_to_reviewer', ctx.demand.status, ctx.actor)
  if (!d.ok) return NextResponse.json({ error: d.error }, { status: d.status })

  const { count } = await ctx.db.from('deliveries').select('id', { count: 'exact', head: true }).eq('demand_id', ctx.demand.id)
  if (!count) return NextResponse.json({ error: 'Gere ou envie um rascunho antes de encaminhar ao Revisor.' }, { status: 409 })

  const ok = await changeStatus(ctx, d.to, { notes: 'Encaminhado ao Advogado Revisor', auditAction: 'forward_to_reviewer' })
  if (!ok) return NextResponse.json({ error: 'A demanda mudou de status enquanto você agia. Recarregue a página.' }, { status: 409 })
  return NextResponse.json({ success: true, status: d.to })
}
