import { NextRequest, NextResponse } from 'next/server'
import { changeStatus, loadDemandContext } from '@/lib/demand-actor'
import { decideFlowAction } from '@/lib/demand-flow'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// POST /api/demands/[id]/approve-for-signing: o Revisor aprova a peça e abre o Checkpoint de Assinatura.
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const loaded = await loadDemandContext(params.id)
  if (!loaded.ok) return NextResponse.json({ error: loaded.error }, { status: loaded.status })
  const { ctx } = loaded

  const d = decideFlowAction('approve_for_signing', ctx.demand.status, ctx.actor)
  if (!d.ok) return NextResponse.json({ error: d.error }, { status: d.status })

  const ok = await changeStatus(ctx, d.to, { notes: 'Aprovado pelo Revisor para assinatura', auditAction: 'approve_for_signing' })
  if (!ok) return NextResponse.json({ error: 'A demanda mudou de status enquanto você agia. Recarregue a página.' }, { status: 409 })
  return NextResponse.json({ success: true, status: d.to })
}
