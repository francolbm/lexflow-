import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { isPlatformStaff, isLegalTrainer, type OrgRole } from '@/lib/types'
import { decideCreateDemand, hasOab } from '@/lib/demand-flow'
import { QUOTA_ERROR } from '@/lib/quota'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const Body = z.object({
  organization_id: z.string().uuid(),
  cliente_id: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1),
  demand_type: z.string().min(1),
  area_of_law: z.string().min(1),
  urgency: z.string().min(1),
  objective: z.string().trim().min(1),
  facts: z.string().trim().min(1),
  strategic_notes: z.string().nullable().optional(),
})

// POST /api/demandas: abre a demanda (antes o formulário inseria direto pelo navegador).
// Checa aqui o papel e a OAB (dono/advogado sem OAB = 403) e grava com o cliente DO USUÁRIO,
// para que a RLS (assinatura ativa) e o gatilho de cota continuem valendo exatamente como antes.
export async function POST(request: NextRequest) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const parsed = Body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Dados da solicitação incompletos.' }, { status: 400 })
  const b = parsed.data

  const db = createServiceClient()
  const [{ data: profile }, { data: member }] = await Promise.all([
    supabase.from('profiles').select('role, oab_number, oab_uf').eq('id', user.id).single(),
    db.from('organization_members').select('role, is_reviewer')
      .eq('organization_id', b.organization_id).eq('user_id', user.id).eq('status', 'active').maybeSingle(),
  ])

  const d = decideCreateDemand({
    staff: isPlatformStaff(profile?.role), supportMode: false,
    orgRole: (member?.role as OrgRole | undefined) ?? null,
    isReviewer: !!member?.is_reviewer,
    isTrainer: isLegalTrainer(profile?.role),
    hasOab: hasOab(profile),
  })
  if (!d.ok) return NextResponse.json({ error: d.error }, { status: d.status })

  const { data: demand, error } = await supabase.from('demands').insert({
    organization_id: b.organization_id,
    created_by: user.id,
    cliente_id: b.cliente_id ?? null,
    title: b.title,
    demand_type: b.demand_type,
    area_of_law: b.area_of_law,
    urgency: b.urgency,
    objective: b.objective,
    facts: b.facts,
    strategic_notes: b.strategic_notes || null,
    status: 'received',
  }).select().single()

  if (error) {
    // 42501 = RLS (assinatura inativa); QUOTA_ERROR = cota. O formulário traduz pelo `code`.
    const status = error.code === '42501' ? 403 : error.code === QUOTA_ERROR ? 402 : 500
    return NextResponse.json({ error: error.message, code: error.code ?? null }, { status })
  }
  return NextResponse.json({ demand })
}
