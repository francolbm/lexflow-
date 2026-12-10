import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { NovoClienteClient } from './NovoClienteClient'

export default async function NovoClientePage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (profile?.role === 'jurista_treinador') redirect('/admin')
  // Assistant não cadastra cliente (regra 10/12/2026 — deve pedir pra admin/lawyer).
  const { data: membership } = await supabase.from('organization_members')
    .select('role').eq('user_id', user.id).eq('status', 'active').maybeSingle()
  if (membership?.role === 'assistant') redirect('/')

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#060f1e' }}>
      <Header profile={profile} title='Novo cliente' />
      <main className='mx-auto max-w-2xl px-4 py-8'>
        <h1 className='mb-6 text-2xl font-bold text-white'>Novo cliente</h1>
        <div className='rounded-lg border border-white/10 p-6' style={{ backgroundColor: '#112240' }}>
          <NovoClienteClient />
        </div>
      </main>
    </div>
  )
}
