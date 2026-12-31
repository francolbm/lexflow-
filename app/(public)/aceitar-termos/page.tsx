import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { canAccessAdminPanel } from '@/lib/types'
import AceitarTermosForm from './AceitarTermosForm'

// Porta de entrada para quem entrou por convite e ainda não aceitou os termos.
// Os layouts da área logada mandam para cá enquanto accepted_terms_at estiver vazio.
export default async function AceitarTermosPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, accepted_terms_at')
    .eq('id', user.id)
    .single()

  if (profile?.accepted_terms_at) {
    redirect(canAccessAdminPanel(profile.role) ? '/admin' : '/dashboard')
  }

  return <AceitarTermosForm />
}
