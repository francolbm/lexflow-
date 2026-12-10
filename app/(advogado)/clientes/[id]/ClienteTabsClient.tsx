'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ClientReportKPIs } from '@/components/clientes/ClientReportKPIs'
import { ClientTimeline, type DemandSummary } from '@/components/clientes/ClientTimeline'
import type { ClienteRow, ClienteStatus } from '@/lib/clientes'

type Tab = 'dados' | 'demandas' | 'resumo'

export function ClienteTabsClient({
  cliente, demands, kpis, canChangeStatus,
}: {
  cliente: ClienteRow
  demands: DemandSummary[]
  kpis: { total: number; porStatus: Record<string, number>; ultimaAtividade: string | null }
  canChangeStatus: boolean
}) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('dados')
  const [notas, setNotas] = useState(cliente.notas_internas ?? '')
  const [status, setStatus] = useState<ClienteStatus>(cliente.status)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  const patch = async (payload: Record<string, unknown>) => {
    setSaving(true); setMsg(null)
    const res = await fetch(`/api/clientes/${cliente.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
    setSaving(false)
    if (!res.ok) { const b = await res.json().catch(() => ({})); setMsg(b.error ?? 'Erro ao salvar.'); return }
    setMsg('Salvo.')
    router.refresh()
  }

  const tabCls = (id: Tab) => `px-4 py-2 text-sm border-b-2 transition-colors ${tab === id ? 'border-[#d4af37] text-white' : 'border-transparent text-gray-400 hover:text-white'}`

  return (
    <div>
      <div className='mb-4 flex gap-2 border-b border-white/10'>
        <button onClick={() => setTab('dados')} className={tabCls('dados')} data-tab='dados'>Dados</button>
        <button onClick={() => setTab('demandas')} className={tabCls('demandas')} data-tab='demandas'>Demandas ({demands.length})</button>
        <button onClick={() => setTab('resumo')} className={tabCls('resumo')} data-tab='resumo'>Resumo</button>
      </div>

      {tab === 'dados' && (
        <div className='space-y-4 rounded-lg border border-white/10 p-6' style={{ backgroundColor: '#112240' }}>
          <Field label='E-mail' value={cliente.email ?? '—'} />
          <Field label='Telefone' value={cliente.telefone ?? '—'} />
          <Field label='Endereço' value={cliente.endereco_completo ?? '—'} />
          {cliente.tipo_pessoa === 'PF' && (
            <Field label='Data de nascimento' value={cliente.data_nascimento ? new Date(cliente.data_nascimento + 'T00:00:00').toLocaleDateString('pt-BR') : '—'} />
          )}
          <Field label='Cadastrado em' value={new Date(cliente.created_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} />
          <div>
            <label className='block text-xs text-gray-400 mb-1'>Notas internas</label>
            <textarea value={notas} onChange={(e) => setNotas(e.target.value)} className='w-full rounded-md border border-white/10 bg-[#0a192f] px-3 py-2 text-sm text-white min-h-[80px]' />
            <button onClick={() => patch({ notasInternas: notas })} disabled={saving} className='mt-2 rounded-md border border-white/10 px-3 py-1 text-xs text-white hover:bg-white/5 disabled:opacity-50'>Salvar notas</button>
          </div>
          {canChangeStatus && (
            <div>
              <label className='block text-xs text-gray-400 mb-1'>Status</label>
              <select value={status} onChange={(e) => { const s = e.target.value as ClienteStatus; setStatus(s); patch({ status: s }) }} disabled={saving} className='rounded-md border border-white/10 bg-[#0a192f] px-3 py-2 text-sm text-white'>
                <option value='ativo'>Ativo</option>
                <option value='inativo'>Inativo</option>
                <option value='arquivado'>Arquivado</option>
              </select>
            </div>
          )}
          {msg && <div className='text-xs text-gray-400'>{msg}</div>}
        </div>
      )}

      {tab === 'demandas' && <ClientTimeline demands={demands} />}

      {tab === 'resumo' && <ClientReportKPIs data={kpis} />}
    </div>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return <div><div className='text-xs text-gray-400'>{label}</div><div className='text-sm text-white'>{value}</div></div>
}
