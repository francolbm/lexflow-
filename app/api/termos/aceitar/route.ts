import { NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { requestOrigin } from '@/lib/demand-actor'

// Versão vigente dos Termos/Política (ver app/(public)/termos e /privacidade).
const TERMS_VERSION = '1.0'

// Registra o aceite dos Termos de Uso e da Política de Privacidade do próprio
// usuário logado. Usado por quem entrou por convite (o convite não passa pelo
// /cadastro, que grava accepted_terms_at). Só grava se ainda estiver vazio,
// com a hora do servidor; nunca grava para outra pessoa.
export async function POST(request: Request) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  }

  const body = await request.json().catch(() => ({}))
  if (body?.accepted !== true) {
    return NextResponse.json({ error: 'É preciso marcar o aceite.' }, { status: 400 })
  }

  const service = createServiceClient()
  const now = new Date().toISOString()

  const { data: updated, error } = await service
    .from('profiles')
    .update({ accepted_terms_at: now })
    .eq('id', user.id)
    .is('accepted_terms_at', null)
    .select('id')

  if (error) {
    console.error('accept terms error:', error)
    return NextResponse.json({ error: 'Não foi possível registrar o aceite.' }, { status: 500 })
  }

  if (updated && updated.length > 0) {
    const origin = requestOrigin(request.headers)
    const { data: membership } = await service
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .limit(1)
      .maybeSingle()

    await service.from('audit_logs').insert({
      organization_id: membership?.organization_id ?? null,
      user_id: user.id,
      action: 'terms_accepted',
      entity: 'profiles',
      entity_id: user.id,
      new_data: { accepted_terms_at: now, terms_version: TERMS_VERSION },
      ip_address: origin.ip,
      user_agent: origin.userAgent,
    })
  }

  return NextResponse.json({ ok: true })
}
