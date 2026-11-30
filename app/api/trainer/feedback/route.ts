import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { requireTrainer } from '@/lib/trainer-access'
import { TRAINING_VERDICTS, type TrainingVerdict } from '@/lib/trainer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// POST /api/trainer/feedback
// body: { demand_id, delivery_id, verdict, feedback_text }
// Cria 1 linha em training_feedback + 1 em audit_logs. Append-only.
export async function POST(request: NextRequest) {
  const access = await requireTrainer()
  if (access instanceof NextResponse) return access

  const body = await request.json().catch(() => null) as
    | { demand_id?: string; delivery_id?: string; verdict?: string; feedback_text?: string }
    | null

  const demandId = body?.demand_id
  const deliveryId = body?.delivery_id
  const verdict = body?.verdict as TrainingVerdict | undefined
  const feedbackText = (body?.feedback_text ?? '').trim()

  if (!demandId || !deliveryId) {
    return NextResponse.json({ error: 'demand_id e delivery_id são obrigatórios.' }, { status: 400 })
  }
  if (!verdict || !TRAINING_VERDICTS.includes(verdict)) {
    return NextResponse.json({ error: 'Veredito inválido.' }, { status: 400 })
  }
  if (!feedbackText) {
    return NextResponse.json({ error: 'Escreva o feedback.' }, { status: 400 })
  }

  const service = createServiceClient()

  // Valida que delivery_id existe e pertence à demanda informada.
  const { data: delivery } = await service.from('deliveries')
    .select('id, demand_id')
    .eq('id', deliveryId)
    .maybeSingle()
  if (!delivery || delivery.demand_id !== demandId) {
    return NextResponse.json({ error: 'Versão não encontrada para esta demanda.' }, { status: 404 })
  }

  const { data: inserted, error: insErr } = await service.from('training_feedback').insert({
    demand_id: demandId,
    delivery_id: deliveryId,
    trainer_id: access.userId,
    verdict,
    feedback_text: feedbackText,
  }).select('id').single()

  if (insErr || !inserted) {
    return NextResponse.json({ error: 'Erro ao salvar feedback: ' + (insErr?.message ?? 'desconhecido') }, { status: 500 })
  }

  await service.from('audit_logs').insert({
    organization_id: null,
    user_id: access.userId,
    action: 'training_feedback_created',
    entity: 'training_feedback',
    entity_id: inserted.id,
    new_data: { demand_id: demandId, delivery_id: deliveryId, verdict },
  })

  return NextResponse.json({ id: inserted.id }, { status: 201 })
}
