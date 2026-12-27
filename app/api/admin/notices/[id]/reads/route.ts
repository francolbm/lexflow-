import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { isPlatformStaff } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// GET /api/admin/notices/[id]/reads
// Lista quem leu o aviso: { user_id, full_name, email, read_at }[]

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!isPlatformStaff(profile?.role)) return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })

  const db = createServiceClient()
  const { data: reads } = await db
    .from('platform_notice_reads')
    .select('user_id, read_at')
    .eq('notice_id', params.id)
    .order('read_at', { ascending: false })

  const userIds = Array.from(new Set((reads || []).map(r => r.user_id)))
  const { data: profiles } = userIds.length
    ? await db.from('profiles').select('id, full_name, email').in('id', userIds)
    : { data: [] as { id: string; full_name: string; email: string }[] }
  const byId = new Map((profiles || []).map(p => [p.id, p] as const))

  const rows = (reads || []).map(r => ({
    user_id: r.user_id,
    full_name: byId.get(r.user_id)?.full_name || '—',
    email: byId.get(r.user_id)?.email || '—',
    read_at: r.read_at,
  }))

  return NextResponse.json({ reads: rows })
}
