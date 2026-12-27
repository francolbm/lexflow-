import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// POST /api/notices/[id]/read: marca o aviso como lido pelo usuário atual.
// Idempotente: upsert em (notice_id, user_id).

export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const { error } = await supabase
    .from('platform_notice_reads')
    .upsert({ notice_id: params.id, user_id: user.id }, { onConflict: 'notice_id,user_id' })
  if (error) return NextResponse.json({ error: 'Falha ao marcar como lido' }, { status: 500 })

  return NextResponse.json({ success: true })
}
