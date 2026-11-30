import { NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { isLegalTrainer } from '@/lib/types'

export interface TrainerAccess {
  userId: string
}

// Gate para as rotas /api/trainer/*. Devolve { userId } ou a resposta de erro pronta.
// 401: sem usuário logado. 403: logado mas role != 'jurista_treinador'.
export async function requireTrainer(): Promise<TrainerAccess | NextResponse> {
  const { data: { user } } = await createClient().auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  }
  const service = createServiceClient()
  const { data: profile } = await service.from('profiles').select('role').eq('id', user.id).single()
  if (!profile || !isLegalTrainer(profile.role)) {
    return NextResponse.json({ error: 'Acesso restrito ao Jurista Treinador.' }, { status: 403 })
  }
  return { userId: user.id }
}
