'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LEGAL_AREAS } from '@/lib/types'

export interface HistoricoFiltersValue {
  area: string
  q: string
  from: string
  to: string
}

const fieldStyle = {
  background: '#060f1e',
  color: '#e6edf5',
  border: '1px solid #1c3558',
  borderRadius: 6,
  padding: '6px 8px',
  fontSize: 13,
}

export function HistoricoFilters({ initial }: { initial: HistoricoFiltersValue }) {
  const router = useRouter()
  const [v, setV] = useState(initial)

  function apply(e: React.FormEvent) {
    e.preventDefault()
    const p = new URLSearchParams()
    if (v.area) p.set('area', v.area)
    if (v.q.trim()) p.set('q', v.q.trim())
    if (v.from) p.set('from', v.from)
    if (v.to) p.set('to', v.to)
    const qs = p.toString()
    router.push(qs ? `/jurista/historico?${qs}` : '/jurista/historico')
  }

  function clear() {
    setV({ area: '', q: '', from: '', to: '' })
    router.push('/jurista/historico')
  }

  return (
    <form onSubmit={apply} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end', marginBottom: 16 }}>
      <label style={{ color: '#8fa3bd', fontSize: 12, display: 'grid', gap: 4 }}>
        Área
        <select value={v.area} onChange={e => setV({ ...v, area: e.target.value })} style={fieldStyle}>
          <option value="">Todas</option>
          {LEGAL_AREAS.map(a => <option key={a.slug} value={a.slug}>{a.label}</option>)}
        </select>
      </label>
      <label style={{ color: '#8fa3bd', fontSize: 12, display: 'grid', gap: 4 }}>
        Texto
        <input type="text" value={v.q} onChange={e => setV({ ...v, q: e.target.value })} placeholder="Buscar no trecho ou na resposta" style={{ ...fieldStyle, minWidth: 240 }} />
      </label>
      <label style={{ color: '#8fa3bd', fontSize: 12, display: 'grid', gap: 4 }}>
        De
        <input type="date" value={v.from} onChange={e => setV({ ...v, from: e.target.value })} style={fieldStyle} />
      </label>
      <label style={{ color: '#8fa3bd', fontSize: 12, display: 'grid', gap: 4 }}>
        Até
        <input type="date" value={v.to} onChange={e => setV({ ...v, to: e.target.value })} style={fieldStyle} />
      </label>
      <button type="submit" style={{ background: '#d4af37', color: '#060f1e', border: 0, borderRadius: 6, padding: '8px 16px', fontWeight: 600 }}>
        Filtrar
      </button>
      <button type="button" onClick={clear} style={{ background: 'transparent', color: '#8fa3bd', border: '1px solid #1c3558', borderRadius: 6, padding: '8px 12px' }}>
        Limpar
      </button>
    </form>
  )
}
