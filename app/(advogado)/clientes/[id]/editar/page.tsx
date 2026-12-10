import { notFound, redirect } from 'next/navigation'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import type { ClienteRow } from '@/lib/clientes'
import { EditarClienteClient } from './EditarClienteClient'

export const dynamic = 'force-dynamic'

export default async function EditarClientePage({ params }: { params: { id: string } }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (profile?.role === 'jurista_treinador') redirect('/admin')

  const { data: membership } = await supabase.from('organization_members')
    .select('organization_id, role').eq('user_id', user.id).eq('status', 'active').maybeSingle()
  const orgId = membership?.organization_id
  if (!orgId) redirect('/perfil')
  // Assistant não edita cliente (regra 10/12/2026).
  if (membership?.role === 'assistant') redirect('/')

  const service = createServiceClient()
  const { data: cliente } = await service.from('clients')
    .select('*').eq('id', params.id).eq('organization_id', orgId).maybeSingle()
  if (!cliente) notFound()

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#060f1e' }}>
      <Header profile={profile} title='Editar cliente' />
      <main className='mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8'>
        <div className='mb-6'>
          <h1 className='text-2xl font-bold text-white'>Editar cliente</h1>
          <p className='text-sm text-gray-400'>Tipo e CPF/CNPJ não são editáveis (regra de domínio: arquive e crie outro se precisar trocar).</p>
        </div>
        <EditarClienteClient cliente={cliente as ClienteRow} />
      </main>
    </div>
  )
}
