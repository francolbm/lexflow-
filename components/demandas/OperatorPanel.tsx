'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { DemandStatus } from '@/lib/types'
import { ConfirmRedoDialog } from './ConfirmRedoDialog'
import { Loader2, Sparkles, Upload, Send, ShieldAlert, RotateCcw } from 'lucide-react'

interface Props {
  demandId: string
  status: DemandStatus
  /** dono, advogado ou assistente do escritório */
  canOperate: boolean
  /** quem é revisor não precisa deste painel quando a peça está com o revisor (ele tem o painel de revisão) */
  isReviewer?: boolean
}

// Painel do Assistente do Escritório: opera a IA, supervisiona o rascunho e encaminha ao Revisor.
export function OperatorPanel({ demandId, status, canOperate, isReviewer = false }: Props) {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<null | 'generate' | 'upload' | 'forward'>(null)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [confirmingRedo, setConfirmingRedo] = useState(false)

  async function call(kind: 'generate' | 'forward', url: string, body?: Record<string, unknown>) {
    setBusy(kind); setError(''); setInfo('')
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) setError(data.error || 'Não foi possível concluir a ação.')
      else {
        setInfo(kind === 'generate' ? `Rascunho v${data.versionNo} gerado. Leia, ajuste e encaminhe ao Revisor.` : 'Encaminhado ao Advogado Revisor.')
        router.refresh()
      }
    } catch (e) {
      setError('Falha de conexão: ' + (e instanceof Error ? e.message : 'tente novamente'))
    }
    setBusy(null)
  }

  async function upload(file: File) {
    setBusy('upload'); setError(''); setInfo('')
    const form = new FormData()
    form.append('file', file)
    const res = await fetch(`/api/demands/${demandId}/upload-version`, { method: 'POST', body: form })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) setError(data.error || 'Não foi possível enviar a versão.')
    else { setInfo(`Versão v${data.versionNo} enviada.`); router.refresh() }
    setBusy(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const generating = busy === 'generate'
  const disabled = !canOperate || busy !== null

  let body: React.ReactNode
  if (status === 'received') {
    body = (
      <>
        <p className="text-gray-400 text-sm">Briefing recebido. Peça à IA o primeiro rascunho a partir do briefing e dos anexos.</p>
        <Button onClick={() => call('generate', '/api/ai/generate-draft', { demandId })} disabled={disabled} className="w-full gold-btn font-semibold">
          {generating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Sparkles className="h-4 w-4 mr-2" />}
          Gerar Rascunho IA
        </Button>
      </>
    )
  } else if (status === 'in_ai_production') {
    body = <p className="text-gray-400 text-sm flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> A IA está produzindo a peça. Atualize a página em instantes.</p>
  } else if (status === 'in_supervision') {
    body = (
      <>
        <p className="text-gray-400 text-sm">Leia o rascunho, ajuste o que for preciso e encaminhe ao Advogado Revisor.</p>
        <Button disabled variant="outline" className="w-full bg-transparent border-white/10 text-gray-400" title="Chega com o Agente Auditor">
          <ShieldAlert className="h-4 w-4 mr-2" /> Resolver alertas do Auditor (em breve)
        </Button>
        <input ref={fileRef} type="file" accept=".pdf,.doc,.docx,.txt" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f) }} />
        <Button onClick={() => fileRef.current?.click()} disabled={disabled} variant="outline" className="w-full bg-transparent border-white/25 text-white hover:bg-white/10 hover:text-white">
          {busy === 'upload' ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Upload className="h-4 w-4 mr-2" />}
          Ajustar rascunho (enviar versão editada)
        </Button>
        <Button onClick={() => setConfirmingRedo(true)} disabled={disabled} variant="outline" data-redo-button
          className="w-full bg-transparent border-yellow-500/60 text-yellow-300 hover:bg-yellow-500/15 hover:text-yellow-200">
          {generating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <RotateCcw className="h-4 w-4 mr-2" />}
          Refazer do zero
        </Button>
        <Button onClick={() => call('forward', `/api/demands/${demandId}/forward-to-reviewer`)} disabled={disabled} className="w-full gold-btn font-semibold">
          {busy === 'forward' ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Send className="h-4 w-4 mr-2" />}
          Encaminhar ao Revisor
        </Button>
      </>
    )
  } else if (status === 'adjustments_requested') {
    body = (
      <>
        <p className="text-gray-400 text-sm">O Revisor pediu ajustes e a IA deve regerar a peça. Se a regeração não terminou, tente novamente.</p>
        <Button onClick={() => call('generate', '/api/ai/apply-adjustment', { demandId })} disabled={disabled} className="w-full gold-btn font-semibold">
          {generating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Sparkles className="h-4 w-4 mr-2" />}
          Regerar com os ajustes
        </Button>
      </>
    )
  } else if (status === 'in_lawyer_review') {
    body = <p className="text-gray-400 text-sm">A peça está com o Advogado Revisor. Você será avisado se ele pedir ajustes.</p>
  } else if (status === 'signature_checkpoint') {
    body = <p className="text-gray-400 text-sm">O Revisor está no Checkpoint de Assinatura.</p>
  } else if (status === 'finalized') {
    body = <p className="text-green-400 text-sm">Peça finalizada e assinada.</p>
  } else {
    body = <p className="text-gray-500 text-sm">Sem ações disponíveis neste status.</p>
  }

  // Peça com o revisor e quem está logado é o próprio revisor: o painel de revisão cuida disso (evita o aviso "você será avisado...")
  if (isReviewer && (status === 'in_lawyer_review' || status === 'signature_checkpoint')) return null

  return (
    <>
    <ConfirmRedoDialog open={confirmingRedo} onCancel={() => setConfirmingRedo(false)}
      onConfirm={() => { setConfirmingRedo(false); call('generate', '/api/ai/generate-draft', { demandId }) }} />
    <Card className="border-0" style={{ backgroundColor: '#112240' }} data-panel="operator">
      <CardHeader><CardTitle className="text-white text-base">Supervisão da Peça</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {!canOperate && <p className="text-gray-500 text-xs">Você não tem permissão para operar esta demanda.</p>}
        {generating && <p className="text-yellow-300 text-xs">A IA está redigindo a peça. Isso pode levar alguns minutos; não feche esta página.</p>}
        {error && <div className="bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2 text-red-400 text-sm">{error}</div>}
        {info && <div className="bg-green-500/10 border border-green-500/20 rounded-lg px-3 py-2 text-green-400 text-sm">{info}</div>}
        {body}
      </CardContent>
    </Card>
    </>
  )
}
