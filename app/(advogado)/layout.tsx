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

  const [access, filialOrgId] = await Promise.all([getGroupAccess(supabase, user.id), getFilialOrgId(supabase, user.id)])

  return (
    <AdvogadoShell profile={profile} avatarUrl={await getAvatarUrl(supabase, profile?.avatar_url)} showFiliais={access.eligible} showMinhaFilial={!!filialOrgId}>
      {children}
    </AdvogadoShell>
  )
}
