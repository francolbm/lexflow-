'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { InativarClienteModal } from './InativarClienteModal'
import type { MotivoInativacaoTipo } from '@/lib/clientes'

interface Props {
  id: string
  nome: string
  statusAtual: 'ativo' | 'inativo' | 'arquivado'
}

// Inativar faz soft-delete (status='inativo') com motivo obrigatório + preserva audit trail.
// Backend barra se cliente tiver demanda em curso (status != finalized/canceled).
// Hard delete é vedado pela migration v2_3a (sem policy de DELETE).
export function ClientRowActions({ id, nome, statusAtual }: Props) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const inativar = async (tipo: MotivoInativacaoTipo, texto: string) => {
    setBusy(true); setErro(null)
    const r = await fetch(`/api/clientes/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'inativo', motivoInativacaoTipo: tipo, motivoInativacaoTexto: texto }),
    })
    if (!r.ok) {
      const body = await r.json().catch(() => ({}))
      setErro(body.error ?? 'Falha ao inativar.')
      setBusy(false)
      return
    }
    window.location.href = '/clientes'
  }

  return (
    <>
      <div className='flex items-center justify-end gap-2'>
        <Link href={`/clientes/${id}/editar`} className='rounded-md border border-white/10 p-1.5 text-gray-400 hover:bg-white/5 hover:text-white' title='Editar cliente'>
          <Pencil className='h-4 w-4' />
        </Link>
        {statusAtual === 'ativo' && (
          <button onClick={() => setOpen(true)} className='rounded-md border border-white/10 p-1.5 text-gray-400 hover:bg-red-500/10 hover:text-red-400' title='Inativar cliente'>
            <Trash2 className='h-4 w-4' />
          </button>
        )}
      </div>
      <InativarClienteModal
        open={open}
        nome={nome}
        busy={busy}
        erro={erro}
        onCancel={() => { setOpen(false); setErro(null) }}
        onConfirm={inativar}
      />
    </>
  )
}
