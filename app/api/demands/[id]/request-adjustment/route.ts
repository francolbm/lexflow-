import { NextRequest, NextResponse } from 'next/server'
import { changeStatus, loadDemandContext } from '@/lib/demand-actor'
import { decideFlowAction } from '@/lib/demand-flow'
import { runProduction } from '@/lib/ai/run-production'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300 // dispara a nova geração (Produtor) na sequência

// POST /api/demands/[id]/request-adjustment { notes }: o Revisor pede ajustes.
// Registra o pedido, muda para "Ajustes Solicitados" e dispara a regeração; ao terminar vai para "Em Supervisão".
// Se a regeração falhar, a demanda fica em "Ajustes Solicitados" e o assistente pode tentar de novo.
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const loaded = await loadDemandContext(params.id)
  if (!loaded.ok) return NextResponse.json({ error: loaded.error }, { status: loaded.status })
  const { ctx } = loaded

  const body = await request.json().catch(() => null) as { notes?: unknown } | null
  const notes = typeof body?.notes === 'string' ? body.notes.trim() : ''

  const d = decideFlowAction('request_adjustment', ctx.demand.status, ctx.actor, notes)
  if (!d.ok) return NextResponse.json({ error: d.error }, { status: d.status })

  const ok = await changeStatus(ctx, d.to, {
    extra: { adjustment_notes: notes }, notes,
    auditAction: 'demand_request_adjustment', auditNew: { adjustment_notes: notes },
  })
  if (!ok) return NextResponse.json({ error: 'A demanda mudou de status enquanto você agia. Recarregue a página.' }, { status: 409 })

  ctx.demand.status = 'adjustments_requested'
  ctx.demand.adjustment_notes = notes
  const out = await runProduction(ctx)
  if (out.status !== 200) {
    return NextResponse.json({ ...out.body, adjustmentRegistered: true, status: 'adjustments_requested' }, { status: out.status })
  }
  return NextResponse.json({ ...out.body, adjustmentRegistered: true })
}
