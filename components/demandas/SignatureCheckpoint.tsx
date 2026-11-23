'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { SIGNATURE_DECLARATION } from '@/lib/signature'
import { CheckCircle2, Circle, Loader2, PenLine } from 'lucide-react'

interface Props {
  demandId: string
  /** só o Advogado Revisor assina */
  canSign: boolean
  /** texto da peça (última versão) para o revisor ler no checkpoint */
  pieceText: string | null
}

// Checkpoint de Assinatura (cerco jurídico): OAB validada + declaração expressa. Só então "Assinar e Finalizar".
export function SignatureCheckpoint({ demandId, canSign, pieceText }: Props) {
  const router = useRouter()
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function sign() {
    setBusy(true); setError('')
    const res = await fetch(`/api/demands/${demandId}/sign`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ declaration_accepted: true }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) setError(data.error || 'Não foi possível assinar.')
    else router.refresh()
    setBusy(false)
  }

  return (
    <div className="space-y-4" data-checkpoint>
      {pieceText && (
        <div className="rounded-lg p-3 max-h-72 overflow-y-auto" style={{ backgroundColor: '#0a192f' }}>
          <p className="text-gray-500 text-xs uppercase tracking-wide mb-2">Peça a ser assinada</p>
          <div className="text-gray-300 text-xs leading-relaxed whitespace-pre-wrap">{pieceText}</div>
        </div>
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
      {error && <div className="bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2 text-red-400 text-sm">{error}</div>}

      <Button onClick={sign} disabled={!canSign || !accepted || busy} className="w-full gold-btn font-semibold" data-sign-button>
        {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <PenLine className="h-4 w-4 mr-2" />}
        Assinar e Finalizar
      </Button>
    </div>
  )
}
