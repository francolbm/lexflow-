import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { PlusCircle, Search } from 'lucide-react'
import { ClientStatusBadge } from '@/components/clientes/ClientStatusBadge'
import { listClientesQueryFromFilters, type ClienteRow, type ClienteStatus, type TipoPessoa } from '@/lib/clientes'

export default async function ClientesPage({ searchParams }: { searchParams: { status?: string; tipo?: string; busca?: string; page?: string } }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (profile?.role === 'jurista_treinador') redirect('/admin')

  const { data: membership } = await supabase.from('organization_members')
    .select('organization_id').eq('user_id', user.id).eq('status', 'active').maybeSingle()
  const orgId = membership?.organization_id
  if (!orgId) redirect('/perfil')

  const service = createServiceClient()
  const q = listClientesQueryFromFilters({
    status: (searchParams.status as ClienteStatus) ?? undefined,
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
        <div className='mb-6 flex items-center justify-between'>
          <div>
            <h1 className='text-2xl font-bold text-white'>Clientes</h1>
            <p className='text-sm text-gray-400'>Carteira de clientes do escritório</p>
          </div>
          <Link href='/clientes/novo' className='flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium' style={{ backgroundColor: '#d4af37', color: '#060f1e' }}>
            <PlusCircle className='h-4 w-4' /> Novo cliente
          </Link>
        </div>

        <form className='mb-4 flex flex-wrap gap-3' action='/clientes'>
          <div className='relative flex-1 min-w-[200px]'>
            <Search className='absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500' />
            <input name='busca' defaultValue={searchParams.busca ?? ''} placeholder='Buscar por nome ou CPF/CNPJ' className='w-full rounded-md border border-white/10 bg-[#0a192f] py-2 pl-9 pr-3 text-sm text-white placeholder:text-gray-500' />
          </div>
          <select name='status' defaultValue={searchParams.status ?? ''} className='rounded-md border border-white/10 bg-[#0a192f] px-3 py-2 text-sm text-white'>
            <option value=''>Ativo + Inativo</option>
            <option value='ativo'>Ativo</option>
            <option value='inativo'>Inativo</option>
            <option value='arquivado'>Arquivado</option>
          </select>
          <select name='tipo' defaultValue={searchParams.tipo ?? ''} className='rounded-md border border-white/10 bg-[#0a192f] px-3 py-2 text-sm text-white'>
            <option value=''>PF + PJ</option>
            <option value='PF'>PF</option>
            <option value='PJ'>PJ</option>
          </select>
          <button type='submit' className='rounded-md border border-white/10 px-4 py-2 text-sm text-white hover:bg-white/5'>Filtrar</button>
        </form>

        <div className='overflow-hidden rounded-lg border border-white/10'>
          <table className='w-full'>
            <thead className='bg-white/5 text-left text-xs uppercase text-gray-400'>
              <tr>
                <th className='px-4 py-3'>Nome</th>
                <th className='px-4 py-3'>Tipo</th>
                <th className='px-4 py-3'>CPF / CNPJ</th>
                <th className='px-4 py-3'>Status</th>
              </tr>
            </thead>
            <tbody className='divide-y divide-white/5'>
              {rows.length === 0 && (
                <tr><td colSpan={4} className='px-4 py-8 text-center text-sm text-gray-500'>Nenhum cliente encontrado.</td></tr>
              )}
              {rows.map((c) => (
                <tr key={c.id} className='hover:bg-white/5'>
                  <td className='px-4 py-3 text-sm text-white'><Link href={`/clientes/${c.id}`} className='hover:underline'>{c.nome}</Link></td>
                  <td className='px-4 py-3 text-sm text-gray-400'>{c.tipo_pessoa}</td>
                  <td className='px-4 py-3 text-sm text-gray-400'>{c.cpf_ou_cnpj_formatado ?? c.cpf_ou_cnpj}</td>
                  <td className='px-4 py-3'><ClientStatusBadge status={c.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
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
