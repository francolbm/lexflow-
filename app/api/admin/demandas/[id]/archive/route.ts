import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServerClient } from '@supabase/ssr'
import { canAccessAdminPanel } from '@/lib/types'

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (!profile || !canAccessAdminPanel(profile.role)) {
    return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })
  }

  let body: { note?: string } = {}
  try { body = await request.json() } catch {}
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 2000) : ''

  const service = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll() { return [] }, setAll() {} } }
  )

  const { data: demand, error: fetchError } = await service
    .from('demands')
    .select('id, organization_id, archived_at, status')
    .eq('id', params.id)
    .single()

  if (fetchError || !demand) {
    return NextResponse.json({ error: 'Demanda não encontrada' }, { status: 404 })
  }
  if (demand.archived_at) {
    return NextResponse.json({ error: 'Demanda já arquivada' }, { status: 400 })
  }

  const archivedAt = new Date().toISOString()
  const { error: updateError } = await service
    .from('demands')
    .update({
      archived_at: archivedAt,
      archived_by: user.id,
      archive_note: note || null,
    })
    .eq('id', params.id)

  if (updateError) {
    return NextResponse.json({ error: 'Erro ao arquivar: ' + updateError.message }, { status: 500 })
  }

  if (note) {
    await service.from('comments').insert({
      demand_id: params.id,
      organization_id: demand.organization_id,
      author_user_id: user.id,
      body: '[ARQUIVAMENTO APROVADO] ' + note,
      internal_only: true,
    })
  }

  await service.from('audit_logs').insert({
    organization_id: demand.organization_id,
    user_id: user.id,
    action: 'demand_archived',
    entity: 'demands',
    entity_id: params.id,
    new_data: { archived_at: archivedAt, note: note || null, previous_status: demand.status },
  })

  return NextResponse.json({ success: true, archived_at: archivedAt })
}
