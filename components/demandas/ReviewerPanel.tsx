'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { DemandStatus } from '@/lib/types'
import { SignatureCheckpoint } from './SignatureCheckpoint'
import { CheckCircle, Loader2, MessageSquareWarning } from 'lucide-react'

interface Props {
  demandId: string
  status: DemandStatus
  /** is_reviewer = true: só ele solicita ajustes, aprova e assina */
  canReview: boolean
  /** versão mais recente (a que será assinada) */
  versionNo: number | null
}

// Painel do Advogado Revisor. O dono (admin) vê o painel; os botões só habilitam se ele também for revisor.
export function ReviewerPanel({ demandId, status, canReview, versionNo }: Props) {
  const router = useRouter()
  const [adjusting, setAdjusting] = useState(false)
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState<null | 'adjust' | 'approve'>(null)
  const [error, setError] = useState('')

  async function post(kind: 'adjust' | 'approve', url: string, body?: Record<string, unknown>) {
    setBusy(kind); setError('')
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Não foi possível concluir a ação.')
        // pedido registrado mas a regeração falhou: a demanda já mudou de status, atualiza a tela
        if (data.adjustmentRegistered) router.refresh()
      } else if (kind === 'adjust' && data.versionNo) {
        // faixa verde na página ("Ajuste aplicado: a IA gerou a vN...") — o painel some quando o status volta para Em Supervisão
        setAdjusting(false); setNotes('')
        router.replace(`/demandas/${demandId}?ajuste=${data.versionNo}`)
        router.refresh()
      } else { setAdjusting(false); setNotes(''); router.refresh() }
    } catch (e) {
      setError('Falha de conexão: ' + (e instanceof Error ? e.message : 'tente novamente'))
    }
    setBusy(null)
  }

  if (status !== 'in_lawyer_review' && status !== 'signature_checkpoint') return null

  return (
    <Card className="border-0" style={{ backgroundColor: '#112240' }} data-panel="reviewer">
      <CardHeader>
        <CardTitle className="text-white text-base">
          {status === 'signature_checkpoint' ? 'Checkpoint de Assinatura' : 'Revisão do Advogado'}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {status === 'in_lawyer_review' && (
          <>
            {canReview
              ? <p className="text-gray-300 text-sm" data-reviewer-intro>Você é o Revisor desta demanda. Leia a peça acima e decida: aprovar ou solicitar ajustes.</p>
              : <p className="text-yellow-300 text-xs">Somente o Advogado Revisor pode pedir ajustes ou aprovar para assinatura.</p>}
            {error && <div className="bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2 text-red-400 text-sm">{error}</div>}

            {adjusting ? (
              <div className="space-y-3" data-adjust-form>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Descreva os ajustes que a IA deve fazer..."
                  className="bg-white/5 border-white/20 text-white placeholder:text-gray-500 min-h-[100px]" />
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setAdjusting(false)} disabled={busy !== null} className="border-white/20 text-gray-300">Cancelar</Button>
                  <Button onClick={() => post('adjust', `/api/demands/${demandId}/request-adjustment`, { notes })}
                    disabled={!canReview || busy !== null || !notes.trim()} className="flex-1 gold-btn font-semibold">
                    {busy === 'adjust' ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                    Enviar pedido e regerar com IA
                  </Button>
                </div>
                {busy === 'adjust' && <p className="text-yellow-300 text-xs">A IA está regerando a peça; pode levar alguns minutos.</p>}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Button variant="outline" onClick={() => setAdjusting(true)} disabled={!canReview || busy !== null}
                  className="border-yellow-500/40 text-yellow-300 hover:bg-yellow-500/10 font-semibold">
                  <MessageSquareWarning className="h-4 w-4 mr-2" /> Solicitar Ajustes
                </Button>
                <Button onClick={() => post('approve', `/api/demands/${demandId}/approve-for-signing`)} disabled={!canReview || busy !== null}
                  className="gold-btn font-semibold">
                  {busy === 'approve' ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <CheckCircle className="h-4 w-4 mr-2" />}
                  Aprovar para Assinatura
                </Button>
              </div>
            )}
          </>
        )}

        {status === 'signature_checkpoint' && (
          <SignatureCheckpoint demandId={demandId} canSign={canReview} versionNo={versionNo} />
        )}
      </CardContent>
    </Card>
  )
}
