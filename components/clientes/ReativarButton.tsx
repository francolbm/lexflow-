'use client'

import { useState } from 'react'
import { RotateCcw, Loader2 } from 'lucide-react'
import { useConfirm } from '@/components/ui/ConfirmDialog'

interface Props { id: string; nome: string }

// Botão de reativar (1 clique) usado em /clientes/inativos. Chama PATCH /api/clientes/[id] com status='ativo'.
// Admin e Lawyer podem reativar; assistant nem acessa a tela.
export function ReativarButton({ id, nome }: Props) {
  const confirm = useConfirm()
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const reativar = async () => {
    const ok = await confirm({
      title: `Reativar "${nome}"?`,
      message: 'O cliente volta à carteira ativa e poderá ser vinculado a novas demandas. O histórico de inativação fica preservado.',
      confirmLabel: 'Reativar',
      tone: 'success',
    })
    if (!ok) return
    setBusy(true); setErro(null)
    const r = await fetch(`/api/clientes/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'ativo' }),
    })
    if (!r.ok) {
      const body = await r.json().catch(() => ({}))
      setErro(body.error ?? 'Falha ao reativar.')
      setBusy(false)
      return
    }
    window.location.href = '/clientes/inativos'
  }

  return (
    <div className='flex items-center justify-end gap-2'>
      <button
        onClick={reativar}
        disabled={busy}
        className='flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50'
        title='Reativar cliente'
      >
        {busy ? <Loader2 className='h-3.5 w-3.5 animate-spin' /> : <RotateCcw className='h-3.5 w-3.5' />}
        Reativar
      </button>
      {erro && <span className='text-xs text-red-400'>{erro}</span>}
    </div>
  )
}
