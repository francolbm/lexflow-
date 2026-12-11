import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { ArrowLeft } from 'lucide-react'
import { ReativarButton } from '@/components/clientes/ReativarButton'
import { MOTIVOS_INATIVACAO, type ClienteRow, type MotivoInativacaoTipo } from '@/lib/clientes'

// Tela separada de inativos (regra 10/12/2026) — admin + lawyer reativam em 1 clique.
// Assistant não acessa.
export const dynamic = 'force-dynamic'

const MOTIVO_LABEL: Record<MotivoInativacaoTipo, string> = Object.fromEntries(
  MOTIVOS_INATIVACAO.map((m) => [m.value, m.label]),
) as Record<MotivoInativacaoTipo, string>

export default async function ClientesInativosPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (profile?.role === 'jurista_treinador') redirect('/admin')

  const { data: membership } = await supabase.from('organization_members')
    .select('organization_id, role').eq('user_id', user.id).eq('status', 'active').maybeSingle()
  const orgId = membership?.organization_id
  if (!orgId) redirect('/perfil')
  // Assistant não tem acesso à área de clientes (regra 10/12/2026: só vê via ClientPicker).
  if (membership?.role === 'assistant') redirect('/clientes')

  const service = createServiceClient()
  const { data } = await service.from('clients')
    .select('*')
    .eq('organization_id', orgId)
    .eq('status', 'inativo')
    .order('inativado_em', { ascending: false })
  const rows = (data ?? []) as ClienteRow[]

  // Autores: busca nomes em lote
  const autorIds = Array.from(new Set(rows.map((r) => r.inativado_por).filter(Boolean))) as string[]
  const autoresMap: Record<string, string> = {}
  if (autorIds.length) {
    const { data: autores } = await service.from('profiles').select('id, full_name').in('id', autorIds)
    for (const a of (autores ?? []) as { id: string; full_name: string | null }[]) autoresMap[a.id] = a.full_name ?? '—'
  }

  const fmtData = (iso: string | null) => iso ? new Date(iso).toLocaleDateString('pt-BR') : '—'

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#060f1e' }}>
      <Header profile={profile} title='Clientes inativos' />
      <main className='mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8'>
        <div className='mb-6 flex items-center justify-between'>
          <div>
            <Link href='/clientes' className='mb-2 inline-flex items-center gap-1 text-xs text-gray-400 hover:text-white'>
              <ArrowLeft className='h-3.5 w-3.5' /> Voltar à Carteira
            </Link>
            <h1 className='text-2xl font-bold text-white'>Clientes inativos</h1>
            <p className='text-sm text-gray-400'>Reative em 1 clique para voltar à carteira ativa.</p>
          </div>
        </div>

        {/* Desktop: tabela completa. Mobile: cards empilhados com mesmas infos. */}
        <div className='hidden md:block overflow-hidden rounded-lg border border-white/10'>
          <table className='w-full'>
            <thead className='bg-white/5 text-left text-xs uppercase text-gray-400'>
              <tr>
                <th className='px-4 py-3'>Nome</th>
                <th className='px-4 py-3'>Documento</th>
                <th className='px-4 py-3'>Motivo</th>
                <th className='px-4 py-3'>Inativado em</th>
                <th className='px-4 py-3'>Por</th>
                <th className='px-4 py-3 text-right'>Ação</th>
              </tr>
            </thead>
            <tbody className='divide-y divide-white/5'>
              {rows.length === 0 && (
                <tr><td colSpan={6} className='px-4 py-8 text-center text-sm text-gray-500'>Nenhum cliente inativo.</td></tr>
              )}
              {rows.map((c) => (
                <tr key={c.id} className='hover:bg-white/5 align-top'>
                  <td className='px-4 py-3 text-sm text-white'>
                    <div className='font-medium'>{c.nome}</div>
                    <div className='text-xs text-gray-500'>{c.tipo_pessoa}</div>
                  </td>
                  <td className='px-4 py-3 text-sm text-gray-400'>{c.cpf_ou_cnpj_formatado ?? c.cpf_ou_cnpj}</td>
                  <td className='px-4 py-3 text-sm'>
                    <div className='text-gray-300'>{c.motivo_inativacao_tipo ? MOTIVO_LABEL[c.motivo_inativacao_tipo] : '—'}</div>
                    {c.motivo_inativacao_texto && <div className='text-xs text-gray-500 italic'>"{c.motivo_inativacao_texto}"</div>}
                  </td>
                  <td className='px-4 py-3 text-sm text-gray-400'>{fmtData(c.inativado_em)}</td>
                  <td className='px-4 py-3 text-sm text-gray-400'>{c.inativado_por ? (autoresMap[c.inativado_por] ?? '—') : '—'}</td>
                  <td className='px-4 py-3'><ReativarButton id={c.id} nome={c.nome} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className='space-y-3 md:hidden'>
          {rows.length === 0 && (
            <div className='rounded-lg border border-white/10 px-4 py-8 text-center text-sm text-gray-500'>Nenhum cliente inativo.</div>
          )}
          {rows.map((c) => (
            <div key={c.id} className='rounded-lg border border-white/10 bg-white/[0.02] p-4'>
              <div className='mb-2'>
                <div className='text-sm font-medium text-white'>{c.nome}</div>
                <div className='mt-0.5 text-xs text-gray-400'>{c.tipo_pessoa} · {c.cpf_ou_cnpj_formatado ?? c.cpf_ou_cnpj}</div>
              </div>
              <div className='space-y-1 border-t border-white/5 pt-3 text-xs'>
                <div><span className='text-gray-500'>Motivo: </span><span className='text-gray-300'>{c.motivo_inativacao_tipo ? MOTIVO_LABEL[c.motivo_inativacao_tipo] : '—'}</span></div>
                {c.motivo_inativacao_texto && <div className='italic text-gray-500'>"{c.motivo_inativacao_texto}"</div>}
                <div><span className='text-gray-500'>Inativado em: </span><span className='text-gray-400'>{fmtData(c.inativado_em)}</span></div>
                <div><span className='text-gray-500'>Por: </span><span className='text-gray-400'>{c.inativado_por ? (autoresMap[c.inativado_por] ?? '—') : '—'}</span></div>
              </div>
              <div className='mt-3 flex justify-end border-t border-white/5 pt-3'>
                <ReativarButton id={c.id} nome={c.nome} />
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  )
}
