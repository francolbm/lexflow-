'use client'

import { useEffect, useRef, useState } from 'react'
import { X, Loader2 } from 'lucide-react'
import { MOTIVOS_INATIVACAO, type MotivoInativacaoTipo } from '@/lib/clientes'

interface Props {
  open: boolean
  nome: string
  busy: boolean
  erro?: string | null
  onCancel: () => void
  onConfirm: (tipo: MotivoInativacaoTipo, texto: string) => void
}

// Modal de inativação com motivo obrigatório (regra Franco 10/12/2026):
// dropdown de 7 motivos + campo livre 1-20 caracteres.
export function InativarClienteModal({ open, nome, busy, erro, onCancel, onConfirm }: Props) {
  const [tipo, setTipo] = useState<MotivoInativacaoTipo | ''>('')
  const [texto, setTexto] = useState('')
  const [touched, setTouched] = useState(false)
  const firstRef = useRef<HTMLSelectElement>(null)

  useEffect(() => {
    if (open) {
      setTipo(''); setTexto(''); setTouched(false)
      setTimeout(() => firstRef.current?.focus(), 50)
    }
  }, [open])

  if (!open) return null

  const textoLimpo = texto.trim()
  const textoValido = textoLimpo.length >= 1 && textoLimpo.length <= 20
  const tipoValido = tipo !== ''
  const podeEnviar = tipoValido && textoValido && !busy

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!podeEnviar) return
    onConfirm(tipo as MotivoInativacaoTipo, textoLimpo)
  }

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4' role='dialog' aria-modal='true' aria-labelledby='inativar-titulo'>
      <div className='w-full max-w-md rounded-lg border border-white/10 shadow-2xl' style={{ backgroundColor: '#112240' }}>
        <div className='flex items-start justify-between border-b border-white/10 px-5 py-4'>
          <div>
            <h2 id='inativar-titulo' className='text-base font-semibold text-white'>Inativar cliente</h2>
            <p className='mt-0.5 text-xs text-gray-400'>{nome}</p>
          </div>
          <button type='button' onClick={onCancel} aria-label='Fechar' className='rounded-md p-1 text-gray-400 hover:bg-white/10 hover:text-white'>
            <X className='h-4 w-4' />
          </button>
        </div>

        <form onSubmit={submit} className='space-y-4 p-5'>
          <div>
            <label className='block text-xs text-gray-400 mb-1'>Motivo da inativação <span className='text-red-400'>*</span></label>
            <select
              ref={firstRef}
              value={tipo}
              onChange={(e) => setTipo(e.target.value as MotivoInativacaoTipo)}
              onBlur={() => setTouched(true)}
              className={`w-full rounded-md border px-3 py-2 text-sm bg-[#0a192f] text-white ${touched && !tipoValido ? 'border-red-500' : 'border-white/10'}`}
            >
              <option value=''>Selecione um motivo…</option>
              {MOTIVOS_INATIVACAO.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className='block text-xs text-gray-400 mb-1'>
              Complemento <span className='text-red-400'>*</span>
              <span className='ml-2 text-gray-500'>(1-20 caracteres)</span>
            </label>
            <input
              type='text'
              value={texto}
              maxLength={20}
              onChange={(e) => setTexto(e.target.value)}
              onBlur={() => setTouched(true)}
              placeholder='ex: Faleceu em jun/26'
              className={`w-full rounded-md border px-3 py-2 text-sm bg-[#0a192f] text-white placeholder:text-gray-500 ${touched && !textoValido ? 'border-red-500' : 'border-white/10'}`}
            />
            <div className='mt-1 flex justify-between text-xs'>
              <span className='text-gray-500'>Resumo curto pra entender depois</span>
              <span className={textoLimpo.length > 20 ? 'text-red-400' : 'text-gray-500'}>{textoLimpo.length}/20</span>
            </div>
          </div>

          <div className='rounded-md bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-xs text-amber-200'>
            Cliente inativado some da lista principal. Pode ser reativado em <strong>Clientes → Inativos</strong> ou ao tentar cadastrá-lo de novo.
          </div>

          {erro && <div className='rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300' role='alert'>{erro}</div>}

          <div className='flex justify-end gap-3 pt-2'>
            <button type='button' onClick={onCancel} disabled={busy} className='rounded-md border border-white/10 px-4 py-2 text-sm text-white hover:bg-white/5 disabled:opacity-50'>Cancelar</button>
            <button
              type='submit'
              disabled={!podeEnviar}
              className='rounded-md px-4 py-2 text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed'
              style={{ backgroundColor: '#dc2626', color: '#fff' }}
            >
              {busy ? <Loader2 className='inline h-4 w-4 animate-spin' /> : 'Inativar cliente'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
