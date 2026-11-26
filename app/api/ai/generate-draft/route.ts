import { NextRequest, NextResponse } from 'next/server'
import { loadDemandContext } from '@/lib/demand-actor'
import { decideFlowAction } from '@/lib/demand-flow'
import { runProduction } from '@/lib/ai/run-production'

export const maxDuration = 300 // até 5 min: peças longas (raciocínio + texto) levam mais de 1 min

// POST /api/ai/generate-draft { demandId }: "Gerar Rascunho IA" (manual), pelo assistente/dono/advogado do escritório
// (ou equipe PennaJus em Modo Suporte). Em "Ajustes Solicitados" aplica o ajuste do revisor sobre a última versão.
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as { demandId?: string } | null
  if (!body?.demandId) return NextResponse.json({ error: 'demandId é obrigatório' }, { status: 400 })

  const loaded = await loadDemandContext(body.demandId)
  if (!loaded.ok) return NextResponse.json({ error: loaded.error }, { status: loaded.status })
  const { ctx } = loaded

  const d = decideFlowAction('generate_draft', ctx.demand.status, ctx.actor)
  if (!d.ok) return NextResponse.json({ error: d.error }, { status: d.status })

  const out = await runProduction(ctx)
  return NextResponse.json(out.body, { status: out.status })
}
