'use client'

import { useState } from 'react'
import { advogadoActionLabel } from '@/lib/canal/gap-respond-helper'
import type { TrainerGap } from '@/lib/types'

const REASON_LABEL: Record<string, string> = {
  no_anchor: 'Sem âncora legal',
  low_retrieval: 'Recuperação fraca',
}

export type GapQueueItem = TrainerGap & {
  demand: { title: string | null; area_of_law: string | null; facts_excerpt: string } | null
  lawyer_name: string | null
}

export function GapQueue({ initialGaps }: { initialGaps: GapQueueItem[] }) {
  const [gaps, setGaps] = useState(initialGaps)
  const [openId, setOpenId] = useState<string | null>(null)
  const [ruling, setRuling] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (gaps.length === 0) {
    return <p style={{ color: '#8fa3bd' }}>Nenhuma lacuna pendente.</p>
  }

  async function submit(id: string) {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/jurista/gaps/${id}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trainer_response: ruling.trim() }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(json.error ?? 'Falha ao enviar resposta.')
        return
      }
      setGaps(prev => prev.filter(g => g.id !== id))
      setOpenId(null)
      setRuling('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 12 }}>
      {gaps.map(g => {
        const open = openId === g.id
        return (
          <li key={g.id} style={{ background: '#0d1f38', border: '1px solid #1c3558', borderRadius: 8, padding: 16 }}>
            <button
              type="button"
              onClick={() => { setOpenId(open ? null : g.id); setRuling(''); setError(null) }}
              style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%' }}
            >
              <div style={{ color: '#d4af37', fontSize: 12 }}>
                {REASON_LABEL[g.reason] ?? g.reason}
                {g.demand?.area_of_law ? ` · ${g.demand.area_of_law}` : ''}
                {g.lawyer_name ? ` · ${g.lawyer_name}` : ''}
                {' · '}{advogadoActionLabel(g.advogado_action)}
              </div>
              <div style={{ marginTop: 6, whiteSpace: open ? 'pre-wrap' : 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {g.trecho_recusado}
              </div>
              {g.demand && (
                <div style={{ color: '#9aa8bd', fontSize: 12, marginTop: 6 }}>
                  {g.demand.title ? <strong>{g.demand.title}. </strong> : null}{g.demand.facts_excerpt}
                </div>
              )}
              <div style={{ color: '#8fa3bd', fontSize: 12, marginTop: 6 }}>
                {new Date(g.created_at).toLocaleString('pt-BR')}
              </div>
            </button>
            {open && (
              <div style={{ marginTop: 12 }}>
                {Object.keys(g.retrieval_scores ?? {}).length > 0 && (
                  <div className="text-xs text-[#9aa8bd]" style={{ marginBottom: 8 }}>
                    <div className="mb-1 font-medium">Confiança do retrieval:</div>
                    <ul className="space-y-0.5">
                      {Object.entries(g.retrieval_scores).map(([k, v]) => (
                        <li key={k}>{k}: {typeof v === 'number' ? v.toFixed(3) : String(v)}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <textarea
                  value={ruling}
                  onChange={e => setRuling(e.target.value)}
                  rows={6}
                  placeholder="Resposta (ruling) do jurista treinador"
                  style={{ width: '100%', background: '#060f1e', color: '#e6edf5', border: '1px solid #1c3558', borderRadius: 6, padding: 8 }}
                />
                {error && <p style={{ color: '#ff8a8a', fontSize: 13 }}>{error}</p>}
                <button
                  type="button"
                  disabled={busy || ruling.trim().length < 10}
                  onClick={() => submit(g.id)}
                  style={{ marginTop: 8, background: '#d4af37', color: '#060f1e', border: 0, borderRadius: 6, padding: '8px 16px', fontWeight: 600, opacity: busy || ruling.trim().length < 10 ? 0.5 : 1 }}
                >
                  {busy ? 'Enviando...' : 'Fechar lacuna'}
                </button>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
