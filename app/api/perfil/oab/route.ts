import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { parseOab } from '@/lib/oab'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// POST /api/perfil/oab { oabNumber, oabUf }: o próprio usuário grava número e UF da OAB.
// O navegador não escreve essas colunas (grant por coluna em profiles), por isso passa por aqui.
// OAB já verificada (oab_verified) não muda por aqui: só pelo suporte.
export async function POST(request: NextRequest) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const body = await request.json().catch(() => null) as { oabNumber?: unknown; oabUf?: unknown } | null
  const parsed = parseOab({
    number: typeof body?.oabNumber === 'string' ? body.oabNumber : '',
    uf: typeof body?.oabUf === 'string' ? body.oabUf : '',
  })
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  if (parsed.empty) return NextResponse.json({ error: 'Informe o número e a UF da OAB.' }, { status: 400 })

  const service = createServiceClient()
  const { data: current } = await service.from('profiles')
    .select('oab_number, oab_uf, oab_verified').eq('id', user.id).maybeSingle()
  if (!current) return NextResponse.json({ error: 'Perfil não encontrado' }, { status: 404 })
  if (current.oab_verified) {
    return NextResponse.json({ error: 'Sua OAB já foi verificada. Para alterar, fale com o suporte PennaJus.' }, { status: 409 })
  }

  // Guarda o "antes" para o audit antes de gravar
  const previous = { oab_number: current.oab_number ?? null, oab_uf: current.oab_uf ?? null }
  const { error } = await service.from('profiles')
    .update({ oab_number: parsed.oab_number, oab_uf: parsed.oab_uf, oab_verified: false }).eq('id', user.id)
  if (error) return NextResponse.json({ error: 'Não foi possível salvar a OAB.' }, { status: 500 })

  const { data: membership } = await service.from('organization_members').select('organization_id')
    .eq('user_id', user.id).eq('status', 'active').limit(1).maybeSingle()
  await service.from('audit_logs').insert({
    organization_id: membership?.organization_id ?? null, user_id: user.id, action: 'profile_oab_updated',
    entity: 'profiles', entity_id: user.id,
    previous_data: previous,
    new_data: { oab_number: parsed.oab_number, oab_uf: parsed.oab_uf },
  })
  return NextResponse.json({ success: true, oab_number: parsed.oab_number, oab_uf: parsed.oab_uf })
}
