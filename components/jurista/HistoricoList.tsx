'use client'

import { useState } from 'react'
import { advogadoActionLabel } from '@/lib/canal/gap-respond-helper'
import type { TrainerGap } from '@/lib/types'

const REASON_LABEL: Record<string, string> = {
  no_anchor: 'Sem âncora legal',
  low_retrieval: 'Recuperação fraca',
}

export type HistoricoItem = TrainerGap & {
  demand: { title: string | null; area_of_law: string | null } | null
  lawyer_name: string | null
}

export function HistoricoList({ items, filtered }: { items: HistoricoItem[]; filtered: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null)

  if (items.length === 0) {
    return (
      <p style={{ color: '#8fa3bd' }}>
        {filtered ? 'Nenhum resultado para esses filtros.' : 'Nenhuma lacuna respondida ainda.'}
      </p>
    )
  }

  return (
    <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 12 }}>
      {items.map(g => {
        const open = openId === g.id
        const when = g.resolved_at ?? g.trainer_response_at
        return (
          <li key={g.id} style={{ background: '#0d1f38', border: '1px solid #1c3558', borderRadius: 8, padding: 16 }}>
            <button
              type="button"
              onClick={() => setOpenId(open ? null : g.id)}
              style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%' }}
            >
              <div style={{ color: '#d4af37', fontSize: 12 }}>
                {REASON_LABEL[g.reason] ?? g.reason}
                {g.demand?.area_of_law ? ` · ${g.demand.area_of_law}` : ''}
                {g.lawyer_name ? ` · ${g.lawyer_name}` : ''}
                {' · '}{advogadoActionLabel(g.advogado_action)}
              </div>
              <div style={{ marginTop: 6, color: '#e6edf5', whiteSpace: open ? 'pre-wrap' : 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {g.trecho_recusado}
              </div>
              <div style={{ color: '#8fa3bd', fontSize: 12, marginTop: 6 }}>
                {when ? `Respondida em ${new Date(when).toLocaleString('pt-BR')}` : 'Respondida'}
                {' · '}{open ? 'Ocultar resposta' : 'Ver resposta'}
              </div>
            </button>
            {open && (
              <div style={{ marginTop: 12, borderTop: '1px solid #1c3558', paddingTop: 12 }}>
                <div style={{ color: '#d4af37', fontSize: 12, marginBottom: 4 }}>Resposta do jurista treinador</div>
                <div style={{ color: '#e6edf5', whiteSpace: 'pre-wrap' }}>{g.trainer_response}</div>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
