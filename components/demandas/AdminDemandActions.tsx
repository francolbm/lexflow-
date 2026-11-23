'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { DemandStatus, STATUS_LABELS } from '@/lib/types'
import { SUPPORT_STATUSES } from '@/lib/demand-flow'
import { Loader2, Sparkles, FileSearch } from 'lucide-react'

interface AdminDemandActionsProps {
  demandId: string
  currentStatus: DemandStatus
}

export function AdminDemandActions({ demandId, currentStatus }: AdminDemandActionsProps) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [newStatus, setNewStatus] = useState<DemandStatus | ''>('')
  const [statusNotes, setStatusNotes] = useState('')
  const [internalNote, setInternalNote] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [aiLoading, setAiLoading] = useState<'generate' | 'adjust' | null>(null)
  const [aiPreview, setAiPreview] = useState<{ versionNo: number; text: string } | null>(null)
  const [readingLoading, setReadingLoading] = useState(false)
  const [reading, setReading] = useState<{
    cached: boolean
    total_pages?: number
    total_chars?: number
    cost_cents?: number
    map: any
  } | null>(null)

  const nextStatuses = SUPPORT_STATUSES.filter((s) => s !== currentStatus)

  // Toda gravação da equipe passa pelo servidor, e só com o Modo Suporte ligado (a RLS só deixa a equipe LER).
  async function postAction(payload: Record<string, unknown>) {
    const res = await fetch(`/api/demands/${demandId}/support-action`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
    })
    const data = await res.json().catch(() => ({}))
    return { ok: res.ok, data }
  }

  async function handleStatusUpdate() {
    if (!newStatus) return
    setLoading(true)
    setError('')
    const { ok, data } = await postAction({ action: 'status', newStatus, notes: statusNotes })
    if (!ok) {
      setError('Erro ao atualizar status: ' + (data.error || 'tente novamente'))
    } else {
      setSuccess(`Status atualizado para: ${STATUS_LABELS[newStatus]}`)
      setNewStatus('')
      setStatusNotes('')
      setTimeout(() => { setSuccess(''); router.refresh() }, 1500)
    }
    setLoading(false)
  }

  async function handleGenerateDraft() {
    setAiLoading('generate')
    setError('')
    setAiPreview(null)

    try {
      const res = await fetch('/api/ai/generate-draft', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ demandId }),
      })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Erro ao gerar rascunho com IA')
      } else {
        setAiPreview({ versionNo: data.versionNo, text: data.text })
        setSuccess(`Rascunho v${data.versionNo} gerado por IA (entrega interna).`)
        router.refresh()
      }
    } catch (e: any) {
      setError('Erro ao gerar rascunho: ' + e.message)
    }
    setAiLoading(null)
  }

  async function handleApplyAdjustmentWithAI() {
    setAiLoading('adjust')
    setError('')
    setAiPreview(null)

    try {
      const res = await fetch('/api/ai/apply-adjustment', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ demandId }),
      })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Erro ao aplicar ajuste com IA')
      } else {
        setAiPreview({ versionNo: data.versionNo, text: data.text })
        setSuccess(`Ajuste aplicado por IA — v${data.versionNo} gerada (entrega interna).`)
        router.refresh()
      }
    } catch (e: any) {
      setError('Erro ao aplicar ajuste: ' + e.message)
    }
    setAiLoading(null)
  }

  async function handleReadProcess() {
    setReadingLoading(true)
    setError('')
    setReading(null)

    try {
      const res = await fetch('/api/ai/read-process', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ demandId }),
      })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Erro ao ler o processo')
      } else {
        setReading({
          cached: data.cached,
          total_pages: data.total_pages,
          total_chars: data.total_chars,
          cost_cents: data.cost_cents,
          map: data.map,
        })
        const costLabel = data.cost_cents != null ? ` (custo estimado: R$ ${(data.cost_cents/100).toFixed(2)})` : ''
        setSuccess(
          data.cached
            ? 'Mapa do processo carregado do cache.'
            : `Processo lido com sucesso — ${data.total_pages} páginas em ${data.blocks} bloco(s)${costLabel}.`
        )
        router.refresh()
      }
    } catch (e: any) {
      setError('Erro ao ler processo: ' + e.message)
    }
    setReadingLoading(false)
  }

  async function handleInternalNote() {
    if (!internalNote.trim()) return
    setLoading(true)
    const { ok, data } = await postAction({ action: 'nota', body: internalNote })
    if (!ok) {
      setError('Erro ao salvar a nota: ' + (data.error || 'tente novamente'))
    } else {
      setInternalNote('')
      setSuccess('Nota interna adicionada.')
      setTimeout(() => { setSuccess(''); router.refresh() }, 1500)
    }
    setLoading(false)
  }

  return (
    <Card className="border-0" style={{ backgroundColor: '#0d1f38' }}>
      <CardHeader>
        <CardTitle className="text-white text-base">Intervenção de Suporte</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {error && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2 text-red-400 text-sm">
            {error}
          </div>
        )}
        {success && (
          <div className="bg-green-500/10 border border-green-500/20 rounded-lg px-3 py-2 text-green-400 text-sm">
            {success}
          </div>
        )}

        {/* Status update */}
        {nextStatuses.length > 0 && (
          <div className="space-y-3">
            <Label className="text-gray-300 text-sm font-medium">Atualizar Status</Label>
            <Select value={newStatus} onValueChange={(v) => setNewStatus(v as DemandStatus)}>
              <SelectTrigger className="bg-white/5 border-white/20 text-white">
                <SelectValue placeholder="Selecionar novo status..." />
              </SelectTrigger>
              <SelectContent>
                {nextStatuses.map(s => (
                  <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Textarea
              placeholder="Nota sobre a mudança (opcional)..."
              value={statusNotes}
              onChange={(e) => setStatusNotes(e.target.value)}
              className="bg-white/5 border-white/20 text-white placeholder:text-gray-500 min-h-[70px]"
            />
            <Button
              onClick={handleStatusUpdate}
              disabled={loading || !newStatus}
              className="w-full gold-btn font-semibold"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Atualizar Status
            </Button>
          </div>
        )}

        {/* AI: Ler processo */}
        <div className="space-y-3 pt-2 border-t border-white/10">
          <Label className="text-gray-300 text-sm font-medium flex items-center gap-1.5">
            <FileSearch className="h-3.5 w-3.5" style={{ color: '#d4af37' }} />
            Ler Processo (IA)
          </Label>
          <p className="text-gray-500 text-xs leading-relaxed">
            Extrai partes, linha do tempo, decisões, valores e teses da cópia integral anexada.
            O mapa fica em cache para reuso e alimenta a geração de rascunho.
          </p>
          <Button
            onClick={handleReadProcess}
            disabled={readingLoading}
            variant="outline"
            className="w-full border-yellow-500/40 text-yellow-300 hover:bg-yellow-500/10 font-semibold"
          >
            {readingLoading ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <FileSearch className="h-4 w-4 mr-2" />
            )}
            Ler processo com IA
          </Button>

          {reading && (
            <div className="rounded-lg p-3 space-y-2" style={{ backgroundColor: '#0a192f' }}>
              <div className="flex items-center justify-between">
                <p className="text-gray-500 text-xs uppercase tracking-wide">
                  Mapa do Processo {reading.cached ? '(cache)' : ''}
                </p>
                {reading.cost_cents != null && !reading.cached && (
                  <p className="text-gray-500 text-xs">
                    R$ {(reading.cost_cents / 100).toFixed(2)}
                  </p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-gray-500">Nº do processo: </span>
                  <span className="text-gray-300">{reading.map?.identificacao?.numero || '—'}</span>
                </div>
                <div>
                  <span className="text-gray-500">Tribunal: </span>
                  <span className="text-gray-300">{reading.map?.identificacao?.tribunal || '—'}</span>
                </div>
                <div>
                  <span className="text-gray-500">Fase atual: </span>
                  <span className="text-gray-300">{reading.map?.faseAtual || '—'}</span>
                </div>
                <div>
                  <span className="text-gray-500">Páginas: </span>
                  <span className="text-gray-300">{reading.total_pages ?? '—'}</span>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2 text-xs pt-1 border-t border-white/5">
                <div>
                  <span className="text-gray-500">Partes </span>
                  <span className="text-gray-300 font-semibold">{reading.map?.partes?.length ?? 0}</span>
                </div>
                <div>
                  <span className="text-gray-500">Eventos </span>
                  <span className="text-gray-300 font-semibold">{reading.map?.linhaDoTempo?.length ?? 0}</span>
                </div>
                <div>
                  <span className="text-gray-500">Decisões </span>
                  <span className="text-gray-300 font-semibold">{reading.map?.decisoes?.length ?? 0}</span>
                </div>
                <div>
                  <span className="text-gray-500">Teses </span>
                  <span className="text-gray-300 font-semibold">{reading.map?.teses?.length ?? 0}</span>
                </div>
              </div>
              <details className="pt-2 border-t border-white/5">
                <summary className="text-gray-500 text-xs cursor-pointer hover:text-gray-400">
                  ver JSON completo
                </summary>
                <pre className="text-gray-400 text-[10px] leading-tight whitespace-pre-wrap max-h-64 overflow-y-auto mt-2">
                  {JSON.stringify(reading.map, null, 2)}
                </pre>
              </details>
            </div>
          )}
        </div>

        {/* AI draft generation */}
        <div className="space-y-3 pt-2 border-t border-white/10">
          <Label className="text-gray-300 text-sm font-medium flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" style={{ color: '#d4af37' }} />
            Gerar Rascunho com IA
          </Label>
          <p className="text-gray-500 text-xs leading-relaxed">
            Gera a minuta a partir do briefing e leva a demanda para "Em Supervisão".
          </p>
          <Button
            onClick={handleGenerateDraft}
            disabled={aiLoading !== null}
            className="w-full gold-btn font-semibold"
          >
            {aiLoading === 'generate' ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Sparkles className="h-4 w-4 mr-2" />
            )}
            Gerar Rascunho com IA
          </Button>

          {currentStatus === 'adjustments_requested' && (
            <Button
              onClick={handleApplyAdjustmentWithAI}
              disabled={aiLoading !== null}
              variant="outline"
              className="w-full border-yellow-500/40 text-yellow-300 hover:bg-yellow-500/10 font-semibold"
            >
              {aiLoading === 'adjust' ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Sparkles className="h-4 w-4 mr-2" />
              )}
              Regerar com os ajustes do revisor
            </Button>
          )}

          {aiPreview && (
            <div className="rounded-lg p-3 space-y-2" style={{ backgroundColor: '#0a192f' }}>
              <p className="text-gray-500 text-xs uppercase tracking-wide">
                Prévia — Rascunho IA v{aiPreview.versionNo}
              </p>
              <div className="text-gray-300 text-xs leading-relaxed whitespace-pre-wrap max-h-64 overflow-y-auto">
                {aiPreview.text}
              </div>
            </div>
          )}
        </div>

        {/* Internal note */}
        <div className="space-y-3 pt-2 border-t border-white/10">
          <Label className="text-gray-300 text-sm font-medium">Nota Interna</Label>
          <Textarea
            placeholder="Adicionar nota interna (não visível ao cliente)..."
            value={internalNote}
            onChange={(e) => setInternalNote(e.target.value)}
            className="bg-white/5 border-white/20 text-white placeholder:text-gray-500 min-h-[80px]"
          />
          <Button
            onClick={handleInternalNote}
            disabled={loading || !internalNote.trim()}
            variant="outline"
            className="w-full border-white/20 text-gray-300 hover:bg-white/5"
          >
            Salvar Nota
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
