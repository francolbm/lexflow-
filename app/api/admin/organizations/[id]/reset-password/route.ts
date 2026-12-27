import { NextRequest, NextResponse } from 'next/server'
import { createClient as createSsrClient, createServiceClient } from '@/lib/supabase/server'
import { createClient as createSbClient } from '@supabase/supabase-js'
import { isPlatformStaff } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// POST /api/admin/organizations/[id]/reset-password: dispara e-mail de reset para o DONO do escritório.
// Nunca retorna o e-mail do dono na resposta. Nunca cria senha nova no servidor.

export async function POST(_request: NextRequest, { params }: { params: { id: string } }) {
  const supabase = createSsrClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!isPlatformStaff(profile?.role)) return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })

  const db = createServiceClient()
  const { data: org } = await db
    .from('organizations')
    .select('id, name, owner_user_id')
    .eq('id', params.id)
    .maybeSingle()
  if (!org) return NextResponse.json({ error: 'Escritório não encontrado' }, { status: 404 })
  if (!org.owner_user_id) return NextResponse.json({ error: 'Escritório sem dono cadastrado' }, { status: 404 })

  const { data: ownerProfile } = await db.from('profiles').select('email').eq('id', org.owner_user_id).maybeSingle()
  const email = ownerProfile?.email
  if (!email) return NextResponse.json({ error: 'E-mail do dono não encontrado' }, { status: 404 })

  // Usa cliente anônimo pra chamar resetPasswordForEmail (service role não envia o e-mail).
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://pennajus.com'
  if (!url || !anon) return NextResponse.json({ error: 'Configuração inválida' }, { status: 500 })
  const anonClient = createSbClient(url, anon)
  const { error } = await anonClient.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl}/auth/callback?next=/alterar-senha`,
  })
  if (error) return NextResponse.json({ error: 'Falha ao enviar o e-mail de reset.' }, { status: 500 })

  await db.from('audit_logs').insert({
    organization_id: params.id, user_id: user.id, action: 'owner_password_reset_sent', entity: 'organizations',
    entity_id: params.id, new_data: { owner_user_id: org.owner_user_id, org_name: org.name },
  })

  return NextResponse.json({ success: true })
}
