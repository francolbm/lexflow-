import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { PlusCircle } from 'lucide-react'
import { ClientStatusBadge } from '@/components/clientes/ClientStatusBadge'
import { ClientRowActions } from '@/components/clientes/ClientRowActions'
import { ClientesFilterBar } from '@/components/clientes/ClientesFilterBar'
import { listClientesQueryFromFilters, type ClienteRow, type TipoPessoa } from '@/lib/clientes'

// Lista muda a cada INSERT/PATCH — cache estático confunde o usuário (bug reportado 10/12).
export const dynamic = 'force-dynamic'

export default async function ClientesPage({ searchParams }: { searchParams: { status?: string; tipo?: string; busca?: string; page?: string } }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (profile?.role === 'jurista_treinador') redirect('/admin')

  const { data: membership } = await supabase.from('organization_members')
    .select('organization_id, role').eq('user_id', user.id).eq('status', 'active').maybeSingle()
  const orgId = membership?.organization_id
  if (!orgId) redirect('/perfil')
  // Assistant não acessa carteira (regra 10/12/2026: só vê clientes via ClientPicker na tela de demanda).
  if (membership?.role === 'assistant') redirect('/')

  const service = createServiceClient()
  // Regra 10/12/2026: lista principal mostra SOMENTE ativos. Inativos ficam em /clientes/inativos.
  const q = listClientesQueryFromFilters({
    status: 'ativo',
    tipo: (searchParams.tipo as TipoPessoa) ?? undefined,
    busca: searchParams.busca,
    page: searchParams.page ? Number(searchParams.page) : undefined,
  })
  let query = service.from('clients').select('*', { count: 'exact' })
    .eq('organization_id', orgId).in('status', q.status)
  if (q.tipo) query = query.eq('tipo_pessoa', q.tipo)
  if (q.cpfPrefix) query = query.ilike('cpf_ou_cnpj', `${q.cpfPrefix}%`)
  if (q.nomePrefix) query = query.ilike('nome_normalized', `%${q.nomePrefix}%`)
  const { data, count } = await query.range(q.offset, q.offset + q.limit - 1).order('nome', { ascending: true })
  const rows = (data ?? []) as ClienteRow[]

  const buildHref = (patch: Record<string, string | undefined>) => {
    const params = new URLSearchParams()
    const merged = { ...searchParams, ...patch }
    for (const [k, v] of Object.entries(merged)) if (v) params.set(k, v)
    return `/clientes?${params.toString()}`
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#060f1e' }}>
      <Header profile={profile} title='Clientes' />
      <main className='mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8'>
        <div className='mb-6 flex flex-wrap items-start justify-between gap-3'>
          <div>
            <h1 className='text-2xl font-bold text-white'>Clientes</h1>
            <p className='text-sm text-gray-400'>Carteira de clientes do escritório</p>
          </div>
          <div className='flex items-center gap-2'>
            <Link href='/clientes/inativos' className='flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-gray-300 hover:bg-white/5 sm:px-4' title='Ver clientes inativos pra reativar'>
              Inativos
            </Link>
            <Link href='/clientes/novo' className='flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium sm:px-4' style={{ backgroundColor: '#d4af37', color: '#060f1e' }}>
              <PlusCircle className='h-4 w-4' /> <span className='sm:inline'>Novo cliente</span>
            </Link>
          </div>
        </div>

        <ClientesFilterBar busca={searchParams.busca ?? ''} tipo={searchParams.tipo ?? ''} />

        {/* Desktop: tabela. Mobile: cards com as mesmas infos + ações touch-friendly. */}
        <div className='hidden md:block overflow-hidden rounded-lg border border-white/10'>
          <table className='w-full'>
            <thead className='bg-white/5 text-left text-xs uppercase text-gray-400'>
              <tr>
                <th className='px-4 py-3'>Nome</th>
                <th className='px-4 py-3'>Tipo</th>
                <th className='px-4 py-3'>CPF / CNPJ</th>
                <th className='px-4 py-3'>Status</th>
                <th className='px-4 py-3 text-right'>Ações</th>
              </tr>
            </thead>
            <tbody className='divide-y divide-white/5'>
              {rows.length === 0 && (
                <tr><td colSpan={5} className='px-4 py-8 text-center text-sm text-gray-500'>Nenhum cliente encontrado.</td></tr>
              )}
              {rows.map((c) => (
                <tr key={c.id} className='hover:bg-white/5'>
                  <td className='px-4 py-3 text-sm text-white'><Link href={`/clientes/${c.id}`} className='hover:underline'>{c.nome}</Link></td>
                  <td className='px-4 py-3 text-sm text-gray-400'>{c.tipo_pessoa}</td>
                  <td className='px-4 py-3 text-sm text-gray-400'>{c.cpf_ou_cnpj_formatado ?? c.cpf_ou_cnpj}</td>
                  <td className='px-4 py-3'><ClientStatusBadge status={c.status} /></td>
                  <td className='px-4 py-3'><ClientRowActions id={c.id} nome={c.nome} statusAtual={c.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className='space-y-3 md:hidden'>
          {rows.length === 0 && (
            <div className='rounded-lg border border-white/10 px-4 py-8 text-center text-sm text-gray-500'>Nenhum cliente encontrado.</div>
          )}
          {rows.map((c) => (
            <div key={c.id} className='rounded-lg border border-white/10 bg-white/[0.02] p-4'>
              <div className='flex items-start justify-between gap-3'>
                <Link href={`/clientes/${c.id}`} className='min-w-0 flex-1'>
                  <div className='truncate text-sm font-medium text-white'>{c.nome}</div>
                  <div className='mt-0.5 text-xs text-gray-400'>{c.tipo_pessoa} · {c.cpf_ou_cnpj_formatado ?? c.cpf_ou_cnpj}</div>
                </Link>
                <ClientStatusBadge status={c.status} />
              </div>
              <div className='mt-3 flex justify-end border-t border-white/5 pt-3'>
                <ClientRowActions id={c.id} nome={c.nome} statusAtual={c.status} />
              </div>
            </div>
          ))}
        </div>

        {(count ?? 0) > q.limit && (
          <div className='mt-4 flex items-center justify-between text-sm text-gray-400'>
            <span>Página {Math.floor(q.offset / q.limit) + 1} de {Math.ceil((count ?? 0) / q.limit)}</span>
            <div className='flex gap-2'>
              {q.offset > 0 && <Link href={buildHref({ page: String(Math.floor(q.offset / q.limit)) })} className='rounded-md border border-white/10 px-3 py-1 hover:bg-white/5'>Anterior</Link>}
              {q.offset + q.limit < (count ?? 0) && <Link href={buildHref({ page: String(Math.floor(q.offset / q.limit) + 2) })} className='rounded-md border border-white/10 px-3 py-1 hover:bg-white/5'>Próxima</Link>}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
