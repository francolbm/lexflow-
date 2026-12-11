'use client'

import { useEffect, useRef, useState } from 'react'
import { Search, Plus, X } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ClientForm } from './ClientForm'
import { ClientStatusBadge } from './ClientStatusBadge'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import type { ClienteInput, ClienteRow } from '@/lib/clientes'

export interface ClientPickerProps {
  value: ClienteRow | null
  onChange: (cliente: ClienteRow | null) => void
  /**
   * Papel do operador (passado pelo server component pai). Assistant não cria
   * cliente dentro do picker (regra 10/12/2026) — botão "Criar novo" some.
   */
  role?: 'admin' | 'lawyer' | 'assistant'
}

type DuplicateBody = {
  duplicate: true
  cliente: { id: string; nome: string; status: 'ativo' | 'inativo' | 'arquivado'; tipo_pessoa: 'PF' | 'PJ' } | null
  error?: string
}

// Picker de cliente usado no form de nova demanda. Regras alinhadas em 10/12/2026:
//  - só mostra ATIVOS (inativos/arquivados ficam fora; pra reativar vai na Carteira)
//  - assistant NÃO vê o botão "Criar novo cliente" (back já barra, aqui a gente já esconde)
//  - se tentar criar cliente com CPF duplicado, oferece reativar (igual ao /clientes/novo)
export function ClientPicker({ value, onChange, role }: ClientPickerProps) {
  const [open, setOpen] = useState(false)
  const [busca, setBusca] = useState('')
  const [results, setResults] = useState<ClienteRow[]>([])
  const [loading, setLoading] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const confirm = useConfirm()

  const podeCriar = role !== 'assistant'

  useEffect(() => {
    if (!open) return
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      const params = new URLSearchParams()
      params.set('status', 'ativo') // regra B: picker só mostra ativos
      if (busca) params.set('busca', busca)
      setLoading(true)
      fetch(`/api/clientes?${params.toString()}`)
        .then((r) => r.json())
        .then((j: { rows?: ClienteRow[] }) => setResults(j.rows ?? []))
        .catch(() => setResults([]))
        .finally(() => setLoading(false))
    }, 250)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [busca, open])

  const create = async (input: ClienteInput): Promise<{ ok: boolean; error?: string }> => {
    const res = await fetch('/api/clientes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) })
    const body = await res.json().catch(() => ({}))

    // CPF/CNPJ já existe no escritório: oferece reativar inline em vez de erro seco.
    if (res.status === 409 && (body as DuplicateBody).duplicate && (body as DuplicateBody).cliente) {
      const ex = (body as DuplicateBody).cliente!
      const isAtivo = ex.status === 'ativo'
      const sim = await confirm({
        title: isAtivo ? 'Cliente já está ativo' : 'Esse cliente já existiu na sua base, deseja reativá-lo agora?',
        message: isAtivo ? `${ex.nome} já consta na sua carteira e será selecionado.` : ex.nome,
        confirmLabel: isAtivo ? 'Selecionar' : 'Reativar e selecionar',
        tone: isAtivo ? 'default' : 'success',
      })
      if (!sim) return { ok: false, error: 'Criação cancelada.' }
      if (!isAtivo) {
        const r = await fetch(`/api/clientes/${ex.id}`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'ativo' }),
        })
        if (!r.ok) {
          const b = await r.json().catch(() => ({}))
          return { ok: false, error: b.error ?? 'Não foi possível reativar o cliente.' }
        }
      }
      // Busca cliente completo pra retornar via onChange
      const rr = await fetch(`/api/clientes/${ex.id}`).then((r) => r.json()).catch(() => null)
      if (rr?.cliente) onChange(rr.cliente as ClienteRow)
      setShowForm(false); setOpen(false)
      return { ok: true }
    }

    if (!res.ok) return { ok: false, error: body.error ?? 'Não foi possível criar.' }
    // Caminho normal: busca o novo cliente e seleciona
    const rr = await fetch(`/api/clientes/${body.id}`).then((r) => r.json()).catch(() => null)
    if (rr?.cliente) onChange(rr.cliente as ClienteRow)
    setShowForm(false); setOpen(false)
    return { ok: true }
  }

  return (
    <div data-client-picker>
      {value ? (
        <div className='flex items-center justify-between rounded-md border border-white/10 bg-[#0a192f] px-3 py-2'>
          <div className='flex items-center gap-3'>
            <div>
              <div className='text-sm font-medium text-white'>{value.nome}</div>
              <div className='text-xs text-gray-400'>{value.cpf_ou_cnpj_formatado} · <ClientStatusBadge status={value.status} /></div>
            </div>
          </div>
          <button type='button' onClick={() => onChange(null)} className='text-gray-400 hover:text-white' aria-label='Remover cliente'>
            <X className='h-4 w-4' />
          </button>
        </div>
      ) : (
        <button type='button' onClick={() => setOpen(true)} className='w-full rounded-md border border-dashed border-white/20 bg-[#0a192f] px-3 py-3 text-left text-sm text-gray-400 hover:bg-white/5'>
          <Search className='inline h-4 w-4 mr-2' /> Selecionar cliente
        </button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className='max-w-xl max-h-[90vh] overflow-y-auto bg-[#112240] border-white/10 text-white p-5 sm:p-6'>
          <DialogHeader><DialogTitle>{showForm ? 'Novo cliente' : 'Selecionar cliente'}</DialogTitle></DialogHeader>
          {showForm ? (
            <ClientForm onSubmit={create} onCancel={() => setShowForm(false)} submitLabel='Criar e selecionar' />
          ) : (
            <div className='space-y-3'>
              <input
                autoFocus
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder='Buscar por nome ou CPF/CNPJ'
                className='w-full rounded-md border border-white/10 bg-[#0a192f] px-3 py-2 text-sm text-white placeholder:text-gray-500'
              />
              <div className='max-h-72 overflow-y-auto' data-picker-results>
                {loading && <div className='text-xs text-gray-500 p-2'>Buscando…</div>}
                {!loading && results.length === 0 && (
                  <div className='text-xs text-gray-500 p-2'>
                    Nenhum cliente ativo encontrado.{!podeCriar && ' Peça a um advogado ou administrador para cadastrar.'}
                  </div>
                )}
                {results.map((c) => (
                  <button
                    key={c.id}
                    type='button'
                    onClick={() => { onChange(c); setOpen(false) }}
                    className='flex w-full items-center justify-between rounded-md px-3 py-2 text-left hover:bg-white/5'
                  >
                    <div>
                      <div className='text-sm text-white'>{c.nome}</div>
                      <div className='text-xs text-gray-400'>{c.cpf_ou_cnpj_formatado}</div>
                    </div>
                    <ClientStatusBadge status={c.status} />
                  </button>
                ))}
              </div>
              {podeCriar && (
                <button
                  type='button'
                  onClick={() => setShowForm(true)}
                  className='flex w-full items-center justify-center gap-2 rounded-md border border-white/10 px-3 py-2 text-sm text-white hover:bg-white/5'
                >
                  <Plus className='h-4 w-4' /> Criar novo cliente
                </button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
