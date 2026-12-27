import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { isPlatformStaff } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// POST /api/admin/organizations/[id]/grant-demands { amount: number, reason: string }:
// concede N demandas extras no mês corrente (America/Sao_Paulo). Grants somam ao quota
// via org_demand_usage, não alteram subscriptions.demands_limit.

function currentPeriodSaoPaulo(): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit',
  }).formatToParts(new Date())
  const year = Number(parts.find(p => p.type === 'year')?.value)
  const month = Number(parts.find(p => p.type === 'month')?.value)
  return { year, month }
}

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!isPlatformStaff(profile?.role)) return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })

  const body = await request.json().catch(() => null) as { amount?: unknown; reason?: unknown } | null
  const amount = Number.isFinite(body?.amount as number) ? Math.trunc(body!.amount as number) : NaN
  const reason = typeof body?.reason === 'string' ? body.reason.trim() : ''
  if (!Number.isFinite(amount) || amount < 1 || amount > 100) {
    return NextResponse.json({ error: 'Quantidade deve ser entre 1 e 100.' }, { status: 400 })
  }
  if (!reason) return NextResponse.json({ error: 'Informe o motivo da concessão.' }, { status: 400 })
  if (reason.length > 500) return NextResponse.json({ error: 'Motivo deve ter até 500 caracteres.' }, { status: 400 })

  const db = createServiceClient()
  const { data: org } = await db.from('organizations').select('id').eq('id', params.id).maybeSingle()
  if (!org) return NextResponse.json({ error: 'Escritório não encontrado' }, { status: 404 })

  const { year, month } = currentPeriodSaoPaulo()
  const { data: grant, error } = await db
    .from('demand_grants')
    .insert({
      organization_id: params.id, amount, reason, granted_by: user.id,
      period_year: year, period_month: month,
    })
    .select('id')
    .single()
  if (error || !grant) return NextResponse.json({ error: 'Falha ao registrar a concessão.' }, { status: 500 })

  await db.from('audit_logs').insert({
    organization_id: params.id, user_id: user.id, action: 'demand_grant_created', entity: 'demand_grants',
    entity_id: grant.id, new_data: { amount, reason, period_year: year, period_month: month },
  })

  return NextResponse.json({ success: true, amount, period: { year, month } })
}
