'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { isValidCpf, isValidCnpj, maskCpf, maskCnpj } from '@/lib/br-format'
import type { ClienteInput, TipoPessoa } from '@/lib/clientes'

export interface ClientFormInitial extends Partial<ClienteInput> {}

export interface ClientFormProps {
  initial?: ClientFormInitial
  submitLabel?: string
  onSubmit: (input: ClienteInput) => Promise<{ ok: boolean; error?: string }>
  onCancel?: () => void
}

export function validateClientForm(input: ClienteInput): { ok: boolean; field?: 'nome' | 'cpf_ou_cnpj' | 'email' } {
  if (!input.nome.trim()) return { ok: false, field: 'nome' }
  const digits = (input.cpfOuCnpj || '').replace(/\D/g, '')
  if (input.tipoPessoa === 'PF' && !isValidCpf(digits)) return { ok: false, field: 'cpf_ou_cnpj' }
  if (input.tipoPessoa === 'PJ' && !isValidCnpj(digits)) return { ok: false, field: 'cpf_ou_cnpj' }
  const email = (input.email ?? '').trim()
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, field: 'email' }
  return { ok: true }
}

export function ClientForm({ initial, submitLabel = 'Salvar', onSubmit, onCancel }: ClientFormProps) {
  const [tipo, setTipo] = useState<TipoPessoa>(initial?.tipoPessoa ?? 'PF')
  const [nome, setNome] = useState(initial?.nome ?? '')
  const [doc, setDoc] = useState(initial?.cpfOuCnpj ?? '')
  const [email, setEmail] = useState(initial?.email ?? '')
  const [telefone, setTelefone] = useState(initial?.telefone ?? '')
  const [endereco, setEndereco] = useState(initial?.enderecoCompleto ?? '')
  const [notas, setNotas] = useState(initial?.notasInternas ?? '')
  const [dataNascimento, setDataNascimento] = useState(initial?.dataNascimento ?? '')
  const [err, setErr] = useState<string | null>(null)
  const [field, setField] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const docMask = (v: string) => (tipo === 'PF' ? maskCpf(v) : maskCnpj(v))

  const inputCls = (fieldName: string) =>
    `w-full rounded-md border px-3 py-2 text-sm bg-[#0a192f] text-white placeholder:text-gray-500 ${field === fieldName ? 'border-red-500' : 'border-white/10'}`

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const input: ClienteInput = { tipoPessoa: tipo, nome, cpfOuCnpj: doc, email, telefone, enderecoCompleto: endereco, notasInternas: notas, dataNascimento: tipo === 'PF' ? dataNascimento : '' }
    const v = validateClientForm(input)
    if (!v.ok) {
      setField(v.field ?? null)
      setErr(v.field === 'nome' ? 'Nome é obrigatório.' : v.field === 'cpf_ou_cnpj' ? `${tipo === 'PF' ? 'CPF' : 'CNPJ'} inválido.` : 'E-mail inválido.')
      return
    }
    setField(null); setErr(null); setBusy(true)
    const res = await onSubmit(input)
    setBusy(false)
    if (!res.ok) setErr(res.error ?? 'Não foi possível salvar.')
  }

  return (
    <form onSubmit={submit} data-client-form className='space-y-4'>
      <div className='flex gap-4'>
        <label className='flex items-center gap-2 text-sm text-white'>
          <input type='radio' name='tipo' checked={tipo === 'PF'} onChange={() => setTipo('PF')} /> Pessoa Física
        </label>
        <label className='flex items-center gap-2 text-sm text-white'>
          <input type='radio' name='tipo' checked={tipo === 'PJ'} onChange={() => setTipo('PJ')} /> Pessoa Jurídica
        </label>
      </div>

      <div>
        <label className='block text-xs text-gray-400 mb-1'>{tipo === 'PF' ? 'Nome completo' : 'Razão social'}</label>
        <input className={inputCls('nome')} value={nome} onChange={(e) => setNome(e.target.value)} />
      </div>

      <div>
        <label className='block text-xs text-gray-400 mb-1'>{tipo === 'PF' ? 'CPF' : 'CNPJ'}</label>
        <input className={inputCls('cpf_ou_cnpj')} value={docMask(doc)} onChange={(e) => setDoc(e.target.value)} placeholder={tipo === 'PF' ? '000.000.000-00' : '00.000.000/0000-00'} />
      </div>

      <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
        <div>
          <label className='block text-xs text-gray-400 mb-1'>E-mail</label>
          <input className={inputCls('email')} value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className='block text-xs text-gray-400 mb-1'>Telefone</label>
          <input className={inputCls('telefone')} value={telefone} onChange={(e) => setTelefone(e.target.value)} />
        </div>
      </div>

      {tipo === 'PF' && (
        <div>
          <label className='block text-xs text-gray-400 mb-1'>Data de nascimento <span className='text-gray-500'>(opcional, usada para certidões na Receita)</span></label>
          <input type='date' className={inputCls('data_nascimento') + ' max-w-[220px]'} value={dataNascimento} max={new Date().toISOString().slice(0, 10)} min='1900-01-01' onChange={(e) => setDataNascimento(e.target.value)} />
        </div>
      )}

      <div>
        <label className='block text-xs text-gray-400 mb-1'>Endereço completo</label>
        <input className={inputCls('endereco')} value={endereco} onChange={(e) => setEndereco(e.target.value)} />
      </div>

      <div>
        <label className='block text-xs text-gray-400 mb-1'>Notas internas</label>
        <textarea className={inputCls('notas') + ' min-h-[80px]'} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder='ex: atrasa pagamento, prefere WhatsApp' />
      </div>

      {err && <div className='text-sm text-red-400' role='alert'>{err}</div>}

      <div className='flex justify-end gap-3'>
        {onCancel && <button type='button' onClick={onCancel} className='rounded-md border border-white/10 px-4 py-2 text-sm text-white hover:bg-white/5'>Cancelar</button>}
        <button type='submit' disabled={busy} className='rounded-md px-4 py-2 text-sm font-medium disabled:opacity-50' style={{ backgroundColor: '#d4af37', color: '#060f1e' }}>
          {busy ? <Loader2 className='inline h-4 w-4 animate-spin' /> : submitLabel}
        </button>
      </div>
    </form>
  )
}
