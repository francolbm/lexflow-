import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { ClientStatusBadge } from '@/components/clientes/ClientStatusBadge'
import { ClienteTabsClient } from './ClienteTabsClient'
import type { ClienteRow, ClienteStatus } from '@/lib/clientes'
import type { DemandStatus } from '@/lib/types'
import { Download } from 'lucide-react'

interface DemandRow { id: string; title: string; status: DemandStatus; created_at: string }

export default async function ClienteDetailPage({ params }: { params: { id: string } }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (profile?.role === 'jurista_treinador') redirect('/admin')

  const { data: m } = await supabase.from('organization_members')
    .select('organization_id, role').eq('user_id', user.id).eq('status', 'active').maybeSingle()
  const orgId = m?.organization_id
  if (!orgId) redirect('/perfil')
  // Assistant não acessa página de cliente (regra 10/12/2026).
  if (m?.role === 'assistant') redirect('/')

  const service = createServiceClient()
  const { data: cliente } = await service.from('clients').select('*').eq('id', params.id).eq('organization_id', orgId).maybeSingle()
  if (!cliente) notFound()
  const c = cliente as ClienteRow

  const { data: demandsRaw } = await service.from('demands')
    .select('id, title, status, created_at').eq('cliente_id', params.id).eq('organization_id', orgId)
    .is('archived_at', null)
    .order('created_at', { ascending: false })
  const demands = (demandsRaw ?? []) as DemandRow[]

  const porStatus: Record<string, number> = {}
  for (const d of demands) porStatus[d.status] = (porStatus[d.status] ?? 0) + 1
  const ultimaAtividade = demands[0]?.created_at ?? null

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#060f1e' }}>
      <Header profile={profile} title={c.nome} />
      <main className='mx-auto max-w-5xl px-4 py-8'>
        <div className='mb-6 flex items-start justify-between'>
          <div>
            <div className='flex items-center gap-3'>
              <h1 className='text-2xl font-bold text-white'>{c.nome}</h1>
              <ClientStatusBadge status={c.status as ClienteStatus} />
            </div>
            <p className='mt-1 text-sm text-gray-400'>{c.tipo_pessoa === 'PF' ? 'Pessoa Física' : 'Pessoa Jurídica'} · {c.cpf_ou_cnpj_formatado ?? c.cpf_ou_cnpj}</p>
          </div>
          <div className='flex gap-2'>
            <a href={`/api/clientes/${c.id}/export`} download className='flex items-center gap-2 rounded-md border border-white/10 px-3 py-2 text-sm text-white hover:bg-white/5'>
              <Download className='h-4 w-4' /> Exportar PDF
            </a>
            <Link href='/clientes' className='rounded-md border border-white/10 px-3 py-2 text-sm text-white hover:bg-white/5'>Voltar</Link>
          </div>
        </div>

        <ClienteTabsClient
          cliente={c}
          demands={demands}
          kpis={{ total: demands.length, porStatus, ultimaAtividade }}
          canChangeStatus={m?.role === 'admin' || m?.role === 'lawyer'}
        />
      </main>
    </div>
  )
}
