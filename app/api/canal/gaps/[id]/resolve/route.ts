import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { embed } from '@/lib/jardim/embed'
import { validateGapResolvePayload, buildGapUpdate } from '@/lib/canal/gap-resolve-helper'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// POST /api/canal/gaps/[id]/resolve
// body: { action: 'adapted'|'written_free'|'ignored', input?, legal_area?, artigo_lei? }
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })

  const body = await request.json().catch(() => null)
  const parsed = validateGapResolvePayload(body)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const input = parsed.value

  // RLS esconde gaps de outras orgs: null => 404.
  const { data: gap } = await supabase
    .from('trainer_gaps')
    .select('id, demand_id, organization_id')
    .eq('id', params.id)
    .maybeSingle()
  if (!gap) return NextResponse.json({ error: 'Lacuna não encontrada.' }, { status: 404 })

  let contribId: string | null = null
  if (input.action !== 'ignored') {
    try {
      const emb = await embed(input.input!)
      const { data: contrib, error: insErr } = await supabase
        .from('gap_contributions')
        .insert({
          organization_id: gap.organization_id,
          demand_id: gap.demand_id,
          trainer_gap_id: gap.id,
          input_type: input.action,
          input_text: input.input,
          legal_area: input.legal_area ?? null,
          artigo_lei: input.artigo_lei ?? null,
          embedding: JSON.stringify(emb.embedding),
          embedding_provider: emb.provider,
        })
        .select('id')
        .single()
      if (insErr || !contrib) {
        const forbidden = insErr?.code === '42501'
        return NextResponse.json(
          { error: forbidden ? 'Sem permissão.' : 'Falha ao salvar contribuição.' },
          { status: forbidden ? 403 : 500 },
        )
      }
      contribId = contrib.id
    } catch {
      return NextResponse.json({ error: 'Falha ao gerar embedding.' }, { status: 500 })
    }
  }

  const { data: updated, error: updErr } = await supabase
    .from('trainer_gaps')
    .update(buildGapUpdate(input, contribId))
    .eq('id', gap.id)
    .select('id')
  if (updErr) return NextResponse.json({ error: 'Falha ao atualizar lacuna.' }, { status: 500 })
  if (!updated?.length) return NextResponse.json({ error: 'Sem permissão.' }, { status: 403 })

  return NextResponse.json({ ok: true, gap_contribution_id: contribId })
}
