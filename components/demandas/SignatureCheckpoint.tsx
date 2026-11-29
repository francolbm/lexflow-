'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { SIGNATURE_DECLARATION } from '@/lib/signature'
import { CheckCircle2, Circle, Loader2, PenLine } from 'lucide-react'
import { IncompleteDraftBanner } from './IncompleteDraftBanner'

// Erro do /sign: string curta (padrão) ou banner rico quando o backend devolve 422 incomplete_draft (Task #18 Fase C).
type SignError =
  | { kind: 'none' }
  | { kind: 'simple'; message: string }
  | { kind: 'incomplete'; markers: { marker: string; line?: number }[] }

interface Props {
  demandId: string
  /** só o Advogado Revisor assina */
  canSign: boolean
  /** número da versão (a mais recente) que será assinada; a peça fica na prévia acima */
  versionNo: number | null
}

// Checkpoint de Assinatura (cerco jurídico): OAB validada + declaração expressa. Só então "Assinar e Finalizar".
export function SignatureCheckpoint({ demandId, canSign, versionNo }: Props) {
  const router = useRouter()
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [returnBusy, setReturnBusy] = useState(false)
  const [error, setError] = useState<SignError>({ kind: 'none' })

  async function sign() {
    setBusy(true); setError({ kind: 'none' })
    const res = await fetch(`/api/demands/${demandId}/sign`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ declaration_accepted: true }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      if (res.status === 422 && data?.error === 'incomplete_draft' && Array.isArray(data?.markers_found)) {
        setError({ kind: 'incomplete', markers: data.markers_found })
      } else {
        setError({ kind: 'simple', message: data?.message || data?.error || 'Não foi possível assinar.' })
      }
    } else {
      router.refresh()
    }
    setBusy(false)
  }

  // Fase D: botão "Voltar para revisão" dentro do IncompleteDraftBanner.
  // Desfaz o approve_for_signing (signature_checkpoint -> in_lawyer_review). Passa a contagem
  // de marcadores para o audit log, para medir impacto do bloqueio em produção.
  async function returnToReview() {
    if (error.kind !== 'incomplete') return
    setReturnBusy(true)
    const res = await fetch(`/api/demands/${demandId}/return-to-review`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ markers_count: error.markers.length }),
    })
    if (res.ok) router.refresh()
    else {
      const data = await res.json().catch(() => ({}))
      setError({ kind: 'simple', message: data?.error || 'Não foi possível voltar para a revisão.' })
    }
    setReturnBusy(false)
  }

  return (
    <div className="space-y-4" data-checkpoint>
      {versionNo != null && (
        <p className="flex flex-wrap items-center gap-2 text-gray-300 text-sm" data-signing-version>
          Você está assinando a
          <span className="px-2.5 py-1 rounded-md text-xs font-bold tracking-wider" style={{ backgroundColor: '#d4af37', color: '#060f1e' }}>VERSÃO {versionNo}</span>
          (a peça completa está na prévia acima).
        </p>
      )}

      <div className="flex flex-wrap gap-4 text-sm" data-checkpoint-bar>
        <span className="flex items-center gap-1.5 text-green-400"><CheckCircle2 className="h-4 w-4" /> OAB validada (stub)</span>
        <span className={`flex items-center gap-1.5 ${accepted ? 'text-green-400' : 'text-gray-400'}`}>
          {accepted ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />} Declaração de revisão
        </span>
      </div>

      <label className="flex items-start gap-3 rounded-lg p-3 cursor-pointer" style={{ backgroundColor: '#0a192f' }}>
        <input type="checkbox" checked={accepted} disabled={!canSign || busy} onChange={(e) => setAccepted(e.target.checked)}
          className="mt-1 h-4 w-4 cursor-pointer" data-declaration-checkbox />
        <span className="text-gray-200 text-sm leading-relaxed" data-declaration-text>{SIGNATURE_DECLARATION}</span>
      </label>

      {!canSign && <p className="text-yellow-300 text-xs">Somente o Advogado Revisor pode assinar esta peça.</p>}
      {error.kind === 'simple' && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2 text-red-400 text-sm">{error.message}</div>
      )}
      {error.kind === 'incomplete' && (
        <IncompleteDraftBanner markers={error.markers} onReturnToReview={returnToReview} returnBusy={returnBusy} />
      )}

      <Button onClick={sign} disabled={!canSign || !accepted || busy || error.kind === 'incomplete'} className="w-full gold-btn font-semibold" data-sign-button>
        {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <PenLine className="h-4 w-4 mr-2" />}
        Assinar e Finalizar
      </Button>
    </div>
  )
}
