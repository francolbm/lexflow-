'use client'

import { useState } from 'react'
import type { OfficeData } from '@/lib/office-shared'
import { useToast } from '@/components/ui/toast'

export function IdentidadeVisualFields({ office }: { office: OfficeData }) {
  const [cor, setCor] = useState(office.org.corPrimaria ?? '#0a192f')
  const [nome, setNome] = useState(office.org.nomeFantasiaPdf ?? '')
  const [saving, setSaving] = useState(false)
  const toast = useToast()

  const save = async () => {
    setSaving(true)
    const res = await fetch('/api/escritorio/identidade-visual', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ corPrimaria: cor, nomeFantasiaPdf: nome || null }),
    })
    setSaving(false)
    const body = await res.json().catch(() => ({}))
    if (!res.ok) toast.add({ type: 'error', title: body.error ?? 'Erro ao salvar.' })
    else toast.add({ title: 'Identidade visual atualizada.' })
  }

  const isHexValid = /^#[0-9a-fA-F]{6}$/.test(cor)

  return (
    <div className='space-y-4 border-t border-white/10 pt-4' data-office-section='identidade-visual'>
      <div className='text-sm font-medium text-white'>Cores e nome no PDF</div>

      <div>
        <label className='block text-xs text-gray-400 mb-1'>Cor primária (fallback: azul PennaJus)</label>
        <div className='flex items-center gap-3'>
          <input type='color' value={isHexValid ? cor : '#0a192f'} onChange={(e) => setCor(e.target.value)} className='h-9 w-14 cursor-pointer rounded border border-white/10 bg-transparent' />
          <input type='text' value={cor} onChange={(e) => setCor(e.target.value)} placeholder='#0a192f' className={`w-28 rounded-md border px-2 py-1 text-sm bg-[#0a192f] text-white ${isHexValid ? 'border-white/10' : 'border-red-500'}`} />
          {!isHexValid && <span className='text-xs text-red-400'>Use #RRGGBB</span>}
        </div>
      </div>

      <div>
        <label className='block text-xs text-gray-400 mb-1'>Nome fantasia no PDF (fallback: {office.org.name})</label>
        <input type='text' value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} placeholder={office.org.name} className='w-full rounded-md border border-white/10 bg-[#0a192f] px-3 py-2 text-sm text-white placeholder:text-gray-500' />
      </div>

      <div className='flex justify-end'>
        <button onClick={save} disabled={saving || !isHexValid} className='rounded-md px-4 py-2 text-sm font-medium disabled:opacity-50' style={{ backgroundColor: '#d4af37', color: '#060f1e' }}>
          {saving ? 'Salvando…' : 'Salvar identidade visual'}
        </button>
      </div>
    </div>
  )
}
