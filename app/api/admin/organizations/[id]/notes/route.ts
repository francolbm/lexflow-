import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { isPlatformStaff } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// POST /api/admin/organizations/[id]/notes { body: string }: cria nota interna visível só a staff
// DELETE /api/admin/organizations/[id]/notes?noteId=<uuid>: remove uma nota

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const { data: profile } = await supabase.from('profiles').select('role, full_name').eq('id', user.id).single()
  if (!isPlatformStaff(profile?.role)) return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })

  const body = await request.json().catch(() => null) as { body?: unknown } | null
  const text = typeof body?.body === 'string' ? body.body.trim() : ''
  if (!text) return NextResponse.json({ error: 'A nota não pode estar vazia.' }, { status: 400 })
  if (text.length > 2000) return NextResponse.json({ error: 'A nota deve ter até 2000 caracteres.' }, { status: 400 })

  const db = createServiceClient()
  const { data: org } = await db.from('organizations').select('id').eq('id', params.id).maybeSingle()
  if (!org) return NextResponse.json({ error: 'Escritório não encontrado' }, { status: 404 })

  const { data: note, error } = await db
    .from('org_support_notes')
    .insert({ organization_id: params.id, author_user_id: user.id, body: text })
    .select('id, body, author_user_id, created_at')
    .single()
  if (error || !note) return NextResponse.json({ error: 'Falha ao salvar a nota.' }, { status: 500 })

  await db.from('audit_logs').insert({
    organization_id: params.id, user_id: user.id, action: 'support_note_created', entity: 'org_support_notes',
    entity_id: note.id, new_data: { body: text },
  })

  return NextResponse.json({
    id: note.id, body: note.body, author_name: profile?.full_name || 'Staff', created_at: note.created_at,
  })
}

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!isPlatformStaff(profile?.role)) return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })

  const noteId = request.nextUrl.searchParams.get('noteId')
  if (!noteId) return NextResponse.json({ error: 'noteId é obrigatório' }, { status: 400 })

  const db = createServiceClient()
  const { data: note } = await db.from('org_support_notes').select('id, body').eq('id', noteId).eq('organization_id', params.id).maybeSingle()
  if (!note) return NextResponse.json({ error: 'Nota não encontrada' }, { status: 404 })

  const { error } = await db.from('org_support_notes').delete().eq('id', noteId)
  if (error) return NextResponse.json({ error: 'Falha ao excluir' }, { status: 500 })

  await db.from('audit_logs').insert({
    organization_id: params.id, user_id: user.id, action: 'support_note_deleted', entity: 'org_support_notes',
    entity_id: noteId, old_data: { body: note.body },
  })

  return NextResponse.json({ success: true })
}
