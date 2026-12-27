import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// GET /api/notices/next
// Retorna o próximo aviso ativo não-lido para o usuário atual, ou { notice: null }
// quando não há nada pendente. Usa a RPC next_platform_notice_for_me que aplica
// o filtro de audiência pelo auth.uid().

export async function GET() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ notice: null })

  const { data } = await supabase.rpc('next_platform_notice_for_me').maybeSingle<{
    id: string; title: string; body: string; created_at: string
  }>()

  return NextResponse.json({ notice: data || null })
}
