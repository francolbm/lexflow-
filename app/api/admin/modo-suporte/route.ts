import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { isPlatformStaff } from '@/lib/types'
import { SUPPORT_COOKIE, SUPPORT_TTL_SECONDS, createSupportToken, verifySupportToken } from '@/lib/support-mode'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// POST /api/admin/modo-suporte { enabled: boolean, reason?: string }: liga/desliga o Modo Suporte do super-admin.
// Ligar exige o motivo (mín. 10 caracteres). Tudo vai para o audit_log (organization_id nulo = evento da plataforma).
export async function POST(request: NextRequest) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!isPlatformStaff(profile?.role)) return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })

  const body = await request.json().catch(() => null) as { enabled?: unknown; reason?: unknown } | null
  const enabled = body?.enabled === true
  const reason = typeof body?.reason === 'string' ? body.reason.trim() : ''
  if (enabled && reason.length < 10) {
    return NextResponse.json({ error: 'Informe o motivo da intervenção (mínimo 10 caracteres).' }, { status: 400 })
  }

  const db = createServiceClient()
  await db.from('audit_logs').insert({
    organization_id: null, user_id: user.id, action: enabled ? 'support_mode_on' : 'support_mode_off', entity: 'platform',
    new_data: enabled ? { reason, ttl_seconds: SUPPORT_TTL_SECONDS } : {},
  })

  const res = NextResponse.json({ success: true, enabled })
  if (enabled) {
    res.cookies.set(SUPPORT_COOKIE, createSupportToken(user.id, reason), {
      httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SUPPORT_TTL_SECONDS,
    })
  } else {
    res.cookies.set(SUPPORT_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 })
  }
  return res
}

// GET: estado atual do Modo Suporte (para o botão do menu)
export async function GET() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!isPlatformStaff(profile?.role)) return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
  const s = verifySupportToken(cookies().get(SUPPORT_COOKIE)?.value, user.id)
  return NextResponse.json({ enabled: !!s, reason: s?.reason ?? null, expiresAt: s?.exp ?? null })
}
