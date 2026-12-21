import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { validateGapRespondPayload, buildTrainerResponseUpdate } from '@/lib/canal/gap-respond-helper'
import { isLegalTrainer } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// POST /api/jurista/gaps/[id]/respond
// body: { trainer_response: string }
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!profile || !isLegalTrainer(profile.role)) {
    return NextResponse.json({ error: 'Sem permissão.' }, { status: 403 })
  }

  const body = await request.json().catch(() => null)
  const parsed = validateGapRespondPayload(body)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const { data: gap } = await supabase
    .from('trainer_gaps')
    .select('id')
    .eq('id', params.id)
    .maybeSingle()
  if (!gap) return NextResponse.json({ error: 'Lacuna não encontrada.' }, { status: 404 })

  const { data: updated, error: updErr } = await supabase
    .from('trainer_gaps')
    .update(buildTrainerResponseUpdate(parsed.value.trainer_response))
    .eq('id', gap.id)
    .select('id')
  if (updErr) return NextResponse.json({ error: 'Falha ao atualizar lacuna.' }, { status: 500 })
  if (!updated?.length) return NextResponse.json({ error: 'Sem permissão.' }, { status: 403 })

  return NextResponse.json({ ok: true })
}
