'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { GapResolveDialog } from './GapResolveDialog'
import type { GapReason, TrainerGap, GapResolveInput } from '@/lib/types'

const REASON_LABELS: Record<GapReason, string> = {
  low_retrieval: 'Baixa relevância nas fontes',
  no_anchor: 'Artigo sem âncora',
  high_uncertainty: 'Alta incerteza',
}

const ACTION_LABELS: Record<string, string> = {
  adapted: 'adaptada com tese do advogado',
  written_free: 'escrita pelo advogado',
  ignored: 'ignorada (risco assumido)',
}

function truncate(s: string, n: number) {
  return s.length > n ? s.slice(0, n) + '…' : s
}

export function GapSidePanel({ gaps, demandId }: { gaps: TrainerGap[]; demandId: string }) {
  const router = useRouter()
  const [active, setActive] = useState<TrainerGap | null>(null)

  async function resolve(gap: TrainerGap, payload: GapResolveInput) {
    const res = await fetch(`/api/canal/gaps/${gap.id}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      throw new Error(body.error ?? 'Falha ao resolver lacuna')
    }
    router.refresh()
  }

  return (
    <aside data-demand-id={demandId} className="rounded-lg p-4 space-y-3" style={{ backgroundColor: '#0d1f38', color: '#e6edf5' }}>
      {gaps.length === 0 ? (
        <p className="text-xs text-gray-500">Nenhuma lacuna detectada</p>
      ) : (
        <>
          <span className="inline-block rounded-full px-3 py-1 text-xs font-medium" style={{ backgroundColor: '#d4af3720', color: '#d4af37', border: '1px solid #d4af3760' }}>
            ⚠ {gaps.length} {gaps.length === 1 ? 'ponto sem apoio detectado' : 'pontos sem apoio detectados'}
          </span>
          <ul className="space-y-3">
            {gaps.map(g => {
              const resolved = g.advogado_action !== 'pending'
              return (
                <li key={g.id} className="rounded-md border border-white/10 p-3">
                  <p className="text-sm leading-relaxed">{truncate(g.trecho_recusado, 160)}</p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-xs text-gray-400">{REASON_LABELS[g.reason] ?? g.reason}</span>
                    {resolved ? (
                      <span className="text-xs text-emerald-400">
                        ✓ resolvido pelo advogado, aguardando trainer
                        <span className="block text-gray-500">{ACTION_LABELS[g.advogado_action]}</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActive(g)}
                        className="rounded-md px-3 py-1 text-xs font-medium"
                        style={{ backgroundColor: '#d4af37', color: '#060f1e' }}
                      >
                        Resolver
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}
      {active && (
        <GapResolveDialog
          gap={active}
          open
          onClose={() => setActive(null)}
          onConfirm={p => resolve(active, p)}
        />
      )}
    </aside>
  )
}
