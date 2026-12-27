import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { isPlatformStaff } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// POST /api/admin/notices { title, body, audience_type, targets }
// - audience_type='all': targets ignorado
// - audience_type='organizations': targets = array de CNPJs (com ou sem pontuação)
// - audience_type='users': targets = array de e-mails
// Resolve CNPJ->org_id via endereco e e-mail->user_id via profiles. Se algum não bater,
// retorna 400 com a lista dos não encontrados; nenhum aviso é criado.

const normalizeCnpj = (s: string) => s.replace(/\D+/g, '')

export async function POST(request: NextRequest) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!isPlatformStaff(profile?.role)) return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })

  const body = await request.json().catch(() => null) as {
    title?: unknown; body?: unknown; audience_type?: unknown; targets?: unknown;
  } | null
  const title = typeof body?.title === 'string' ? body.title.trim() : ''
  const text  = typeof body?.body  === 'string' ? body.body.trim()  : ''
  const audienceType = body?.audience_type
  const targetsInput = Array.isArray(body?.targets) ? body!.targets as unknown[] : []
  if (!title) return NextResponse.json({ error: 'Título é obrigatório.' }, { status: 400 })
  if (title.length > 200) return NextResponse.json({ error: 'Título deve ter até 200 caracteres.' }, { status: 400 })
  if (!text) return NextResponse.json({ error: 'Corpo é obrigatório.' }, { status: 400 })
  if (text.length > 4000) return NextResponse.json({ error: 'Corpo deve ter até 4000 caracteres.' }, { status: 400 })
  if (audienceType !== 'all' && audienceType !== 'organizations' && audienceType !== 'users') {
    return NextResponse.json({ error: 'Audiência inválida.' }, { status: 400 })
  }
  if (audienceType !== 'all' && targetsInput.length === 0) {
    return NextResponse.json({ error: 'Informe pelo menos um alvo.' }, { status: 400 })
  }

  const db = createServiceClient()
  const targetRows: { notice_id: string; organization_id?: string; user_id?: string }[] = []
  const notFound: string[] = []

  if (audienceType === 'organizations') {
    const cnpjs = Array.from(new Set(targetsInput.map(t => typeof t === 'string' ? normalizeCnpj(t) : '').filter(Boolean)))
    if (cnpjs.length === 0) return NextResponse.json({ error: 'CNPJ inválido.' }, { status: 400 })
    const { data: ends } = await db.from('endereco').select('cnpj, organization_id').in('cnpj', cnpjs)
    const foundMap = new Map((ends || []).map(e => [normalizeCnpj(e.cnpj || ''), e.organization_id] as const))
    for (const c of cnpjs) {
      const orgId = foundMap.get(c)
      if (!orgId) notFound.push(c)
      else targetRows.push({ notice_id: '', organization_id: orgId })
    }
  } else if (audienceType === 'users') {
    const emails = Array.from(new Set(targetsInput.map(t => typeof t === 'string' ? t.trim().toLowerCase() : '').filter(Boolean)))
    if (emails.length === 0) return NextResponse.json({ error: 'E-mail inválido.' }, { status: 400 })
    const { data: profs } = await db.from('profiles').select('id, email').in('email', emails)
    const foundMap = new Map((profs || []).map(p => [p.email?.toLowerCase(), p.id] as const))
    for (const e of emails) {
      const uid = foundMap.get(e)
      if (!uid) notFound.push(e)
      else targetRows.push({ notice_id: '', user_id: uid })
    }
  }

  if (notFound.length > 0) {
    return NextResponse.json({ error: 'Não encontrados', notFound }, { status: 400 })
  }

  const { data: notice, error } = await db
    .from('platform_notices')
    .insert({ title, body: text, audience_type: audienceType, created_by: user.id, active: true })
    .select('id')
    .single()
  if (error || !notice) return NextResponse.json({ error: 'Falha ao criar aviso.' }, { status: 500 })

  if (targetRows.length > 0) {
    const toInsert = targetRows.map(r => ({ ...r, notice_id: notice.id }))
    const { error: tErr } = await db.from('platform_notice_targets').insert(toInsert)
    if (tErr) {
      await db.from('platform_notices').delete().eq('id', notice.id)
      return NextResponse.json({ error: 'Falha ao registrar alvos.' }, { status: 500 })
    }
  }

  await db.from('audit_logs').insert({
    organization_id: null, user_id: user.id, action: 'platform_notice_created', entity: 'platform_notices',
    entity_id: notice.id, new_data: { title, audience_type: audienceType, targets_count: targetRows.length },
  })

  return NextResponse.json({ id: notice.id, success: true })
}

export async function PATCH(request: NextRequest) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!isPlatformStaff(profile?.role)) return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })

  const body = await request.json().catch(() => null) as { id?: unknown; active?: unknown } | null
  const id = typeof body?.id === 'string' ? body.id : ''
  const active = body?.active === true
  if (!id) return NextResponse.json({ error: 'id é obrigatório' }, { status: 400 })

  const db = createServiceClient()
  const { data: updated, error } = await db
    .from('platform_notices')
    .update({ active, archived_at: active ? null : new Date().toISOString() })
    .eq('id', id)
    .select('id, active')
    .single()
  if (error || !updated) return NextResponse.json({ error: 'Falha ao atualizar' }, { status: 500 })

  await db.from('audit_logs').insert({
    organization_id: null, user_id: user.id, action: active ? 'platform_notice_unarchived' : 'platform_notice_archived',
    entity: 'platform_notices', entity_id: id, new_data: { active },
  })

  return NextResponse.json({ id: updated.id, active: updated.active })
}
