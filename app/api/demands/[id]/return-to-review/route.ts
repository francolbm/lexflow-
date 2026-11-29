import { NextRequest, NextResponse } from 'next/server'
import { changeStatus, loadDemandContext } from '@/lib/demand-actor'
import { decideFlowAction } from '@/lib/demand-flow'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// POST /api/demands/[id]/return-to-review: Task #18 Fase D.
// O Revisor desfaz o approve_for_signing (volta do Checkpoint para "Em Revisão do Advogado")
// quando a peça tem lacunas e precisa de novo ajuste da IA. Body opcional: { markers_count?: number }.
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const loaded = await loadDemandContext(params.id)
  if (!loaded.ok) return NextResponse.json({ error: loaded.error }, { status: loaded.status })
  const { ctx } = loaded

  const d = decideFlowAction('return_to_review', ctx.demand.status, ctx.actor)
  if (!d.ok) return NextResponse.json({ error: d.error }, { status: d.status })

  const body = await request.json().catch(() => null) as { markers_count?: unknown } | null
  const markersCount = typeof body?.markers_count === 'number' && Number.isFinite(body.markers_count) && body.markers_count > 0
    ? Math.floor(body.markers_count) : undefined

  const auditNew: Record<string, unknown> = { from: ctx.demand.status }
  if (markersCount !== undefined) auditNew.markers_count = markersCount

  const ok = await changeStatus(ctx, d.to, {
    notes: 'Revisor voltou do Checkpoint para pedir ajuste (peça com lacunas)',
    auditAction: 'demand_returned_to_review',
    auditNew,
  })
  if (!ok) return NextResponse.json({ error: 'A demanda mudou de status enquanto você agia. Recarregue a página.' }, { status: 409 })
  return NextResponse.json({ success: true, status: d.to })
}
