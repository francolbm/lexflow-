import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { AdvogadoShell } from '@/components/layout/AdvogadoShell'
import { getAvatarUrl } from '@/lib/avatar'
import { getGroupAccess } from '@/lib/filiais-access'
import { getFilialOrgId } from '@/lib/minha-filial-access'

export default async function AdvogadoLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  // Admins/operadores/jurista_treinador vão pro painel staff
  if (profile?.role === 'operador' || profile?.role === 'admin' || profile?.role === 'jurista_treinador') {
    redirect('/admin')
  }

  // Quem entrou por convite não passou pelo /cadastro: pede o aceite antes de usar o app.
  if (!profile?.accepted_terms_at) {
    redirect('/aceitar-termos')
  }

  const [access, filialOrgId] = await Promise.all([getGroupAccess(supabase, user.id), getFilialOrgId(supabase, user.id)])

  // Assistant não enxerga menu "Clientes" no sidebar (regra 10/12/2026).
  const { data: membership } = await supabase.from('organization_members')
    .select('role').eq('user_id', user.id).eq('status', 'active').maybeSingle()
  const hideClientes = membership?.role === 'assistant'

  return (
    <AdvogadoShell profile={profile} avatarUrl={await getAvatarUrl(supabase, profile?.avatar_url)} showFiliais={access.eligible} showMinhaFilial={!!filialOrgId} hideClientes={hideClientes}>
      {children}
    </AdvogadoShell>
  )
}
