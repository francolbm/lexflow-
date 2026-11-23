import { NextRequest, NextResponse } from 'next/server'
import { loadDemandContext } from '@/lib/demand-actor'
import { decideFlowAction } from '@/lib/demand-flow'
import { runProduction } from '@/lib/ai/run-production'

export const maxDuration = 300

// POST /api/ai/apply-adjustment { demandId }: refaz a regeração do ajuste pedido pelo revisor
// (útil se a regeração automática do "Solicitar Ajustes" falhou). Só vale em "Ajustes Solicitados".
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as { demandId?: string } | null
  if (!body?.demandId) return NextResponse.json({ error: 'demandId é obrigatório' }, { status: 400 })

  const loaded = await loadDemandContext(body.demandId)
  if (!loaded.ok) return NextResponse.json({ error: loaded.error }, { status: loaded.status })
  const { ctx } = loaded

  if (ctx.demand.status !== 'adjustments_requested') {
    return NextResponse.json({ error: 'Esta demanda não possui ajustes pendentes.' }, { status: 409 })
  }
  if (!ctx.demand.adjustment_notes) {
    return NextResponse.json({ error: 'Esta demanda não possui notas de ajuste' }, { status: 400 })
  }
  const d = decideFlowAction('generate_draft', ctx.demand.status, ctx.actor)
  if (!d.ok) return NextResponse.json({ error: d.error }, { status: d.status })

  const out = await runProduction(ctx)
  return NextResponse.json(out.body, { status: out.status })
}
