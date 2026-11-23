// Orquestra a produção da IA sobre uma demanda: status -> Em Produção IA, gera, status -> Em Supervisão.
// Se a IA falhar, o status volta ao que era (nada fica preso em "Em Produção IA").
import { changeStatus, type DemandContext } from '@/lib/demand-actor'
import { produceAdjustment, produceInitialDraft } from '@/lib/ai/produce'

export interface ProductionOutcome { status: number; body: Record<string, unknown> }

export async function runProduction(ctx: DemandContext): Promise<ProductionOutcome> {
  const from = ctx.demand.status
  const adjusting = from === 'adjustments_requested'

  const started = await changeStatus(ctx, 'in_ai_production', {
    notes: adjusting ? 'Ajuste solicitado pelo revisor: IA regerando' : 'Rascunho em geração pela IA',
    auditAction: 'status_update', auditNew: { reason: adjusting ? 'ai_adjustment_start' : 'ai_draft_start' },
  })
  if (!started) return { status: 409, body: { error: 'A demanda mudou de status enquanto você agia. Recarregue a página.' } }

  try {
    const result = adjusting
      ? await produceAdjustment(ctx.db, ctx.demand.id, ctx.user.id)
      : await produceInitialDraft(ctx.db, ctx.demand.id, ctx.user.id)

    await changeStatus(ctx, 'in_supervision', {
      from: 'in_ai_production',
      notes: `Versão ${result.versionNo} gerada pela IA${result.truncated ? ' (texto truncado)' : ''}`,
      auditAction: 'status_update', auditNew: { delivery_id: result.deliveryId, was_truncated: result.truncated },
    })
    return {
      status: 200,
      body: { success: true, status: 'in_supervision', deliveryId: result.deliveryId, versionNo: result.versionNo, text: result.text, truncated: result.truncated },
    }
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'erro desconhecido'
    console.error('run-production error:', e)
    // volta ao status anterior para o assistente poder tentar de novo
    await changeStatus(ctx, from, {
      from: 'in_ai_production', notes: 'Falha na geração pela IA: status restaurado',
      auditAction: 'status_update', auditNew: { reason: 'ai_failed', error: message },
    }).catch(() => undefined)
    return { status: 500, body: { error: 'Erro ao gerar com a IA: ' + message } }
  }
}
