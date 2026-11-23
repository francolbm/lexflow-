import { NextRequest, NextResponse } from 'next/server'
import { changeStatus, loadDemandContext, requestOrigin } from '@/lib/demand-actor'
import { decideFlowAction } from '@/lib/demand-flow'
import { SIGNATURE_DECLARATION, validateOab } from '@/lib/signature'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// POST /api/demands/[id]/sign { declaration_accepted: true }: Checkpoint de Assinatura (cerco jurídico).
// Exige: Revisor + status "Checkpoint" + declaração aceita + OAB válida (stub por ora). Grava a assinatura imutável
// (texto EXATO da declaração, IP, user-agent, OAB) e finaliza. O banco só aceita "finalized" com assinatura gravada.
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const loaded = await loadDemandContext(params.id)
  if (!loaded.ok) return NextResponse.json({ error: loaded.error }, { status: loaded.status })
  const { ctx } = loaded

  const d = decideFlowAction('sign', ctx.demand.status, ctx.actor)
  if (!d.ok) return NextResponse.json({ error: d.error }, { status: d.status })

  const body = await request.json().catch(() => null) as { declaration_accepted?: unknown } | null
  if (body?.declaration_accepted !== true) {
    return NextResponse.json({ error: 'É obrigatório aceitar a declaração de revisão para assinar.' }, { status: 400 })
  }

  const { data: profile } = await ctx.db.from('profiles').select('oab_number, oab_uf').eq('id', ctx.user.id).maybeSingle()
  const oab = await validateOab({ number: profile?.oab_number, uf: profile?.oab_uf })
  if (!oab.valid) {
    return NextResponse.json({ error: oab.reason || 'Não foi possível validar a sua inscrição na OAB. Assinatura bloqueada.' }, { status: 403 })
  }

  const { data: last } = await ctx.db.from('deliveries').select('id, version_no')
    .eq('demand_id', ctx.demand.id).order('version_no', { ascending: false }).limit(1).maybeSingle()
  if (!last) return NextResponse.json({ error: 'Não há versão da peça para assinar.' }, { status: 409 })

  const origin = requestOrigin(request.headers)

  // Idempotente: se a assinatura já foi gravada (ex.: falha logo depois), só conclui a finalização
  const { data: existing } = await ctx.db.from('demand_signatures').select('id, delivery_id').eq('demand_id', ctx.demand.id).maybeSingle()
  let deliveryId = existing?.delivery_id as string | undefined
  if (!existing) {
    const { error } = await ctx.db.from('demand_signatures').insert({
      demand_id: ctx.demand.id, organization_id: ctx.demand.organization_id, delivery_id: last.id,
      signed_by: ctx.user.id, signature_declaration: SIGNATURE_DECLARATION,
      oab_number: profile?.oab_number ?? null, oab_uf: profile?.oab_uf ?? null,
      oab_validated_at: oab.validatedAt, oab_validation_source: oab.source,
      ip_address: origin.ip, user_agent: origin.userAgent,
    })
    if (error) return NextResponse.json({ error: 'Não foi possível gravar a assinatura: ' + error.message }, { status: 403 })
    deliveryId = last.id
  }

  const ok = await changeStatus(ctx, d.to, {
    notes: 'Peça assinada pelo Advogado Revisor', auditAction: 'demand_signed',
    auditNew: {
      delivery_id: deliveryId, version_no: last.version_no, declaration: SIGNATURE_DECLARATION,
      oab_validated_at: oab.validatedAt, oab_validation_source: oab.source, ip_address: origin.ip, user_agent: origin.userAgent,
    },
  })
  if (!ok) return NextResponse.json({ error: 'A demanda mudou de status enquanto você agia. Recarregue a página.' }, { status: 409 })
  return NextResponse.json({ success: true, status: d.to })
}
