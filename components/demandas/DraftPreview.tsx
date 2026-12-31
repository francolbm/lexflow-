'use client'

import { useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ORIGIN_LABELS, isTxt, pickVersion, type PreviewVersion } from '@/lib/draft-versions'
import { parseOrFallback } from '@/lib/ai/document-tags'
import { AlertTriangle, Download, FileText, MessageSquareWarning, StickyNote } from 'lucide-react'

interface Props {
  versions: PreviewVersion[]   // da mais nova para a mais antiga (lib/draft-versions.buildVersions)
  /** texto exibido quando ainda não há nenhuma versão */
  emptyHint?: string
}

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) : '—'

// Prévia do rascunho para assistente e revisor: versão atual por padrão; clicar numa versão antiga mostra aquela (comparação).
export function DraftPreview({ versions, emptyHint }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const current = versions[0] ?? null
  const shown = pickVersion(versions, selectedId)
  const parsed = useMemo(() => shown?.text ? parseOrFallback(shown.text) : null, [shown?.text])

  if (!shown || !current) {
    return (
      <Card className="border-0" style={{ backgroundColor: '#112240' }} data-draft-preview="empty">
        <CardHeader><CardTitle className="text-white text-base">Prévia do rascunho</CardTitle></CardHeader>
        <CardContent>
          <p className="text-gray-400 text-sm">{emptyHint ?? 'Ainda não há rascunho. Quando a IA gerar a primeira versão, ela aparece aqui.'}</p>
        </CardContent>
      </Card>
    )
  }

  const isCurrent = shown.id === current.id
  return (
    <Card className="border-0" style={{ backgroundColor: '#112240' }} data-draft-preview="ready">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-md text-xs font-bold tracking-wider" data-version-chip
              style={{ backgroundColor: '#d4af37', color: '#060f1e' }}>
              VERSÃO {shown.versionNo}
            </span>
            {isCurrent
              ? <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-green-500/20 text-green-300 border border-green-500/30" data-current-badge>ATUAL</span>
              : <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-gray-500/20 text-gray-300 border border-gray-500/30" data-old-badge>versão anterior</span>}
            {parsed && parsed.pendentes > 0 && (
              <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-yellow-500/20 text-yellow-200 border border-yellow-500/40" data-pending-badge
                title="Exportação em DOCX/TXT bloqueada até preencher as pendências via 'Pedir ajuste'.">
                {parsed.pendentes} pendência{parsed.pendentes > 1 ? 's' : ''}
              </span>
            )}
            <span className="text-gray-500 text-xs">{ORIGIN_LABELS[shown.origin]} · {fmt(shown.createdAt)}</span>
          </div>
          {shown.fileId && (
            <div className="flex items-center gap-2">
              {isTxt(shown.fileName) && (
                <a href={`/api/demandas/arquivo/${shown.fileId}/docx`} data-download-docx
                  className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold"
                  style={{ backgroundColor: '#d4af37', color: '#060f1e' }}>
                  <Download className="h-3.5 w-3.5" /> Baixar .docx
                </a>
              )}
              <a href={`/api/demandas/arquivo/${shown.fileId}`} data-download-version
                className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-1 text-xs text-gray-200 hover:bg-white/5">
                <Download className="h-3.5 w-3.5" /> {isTxt(shown.fileName) ? 'Baixar .txt' : 'Baixar arquivo'}
              </a>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {shown.adjustmentRequest && (
          <div className="flex items-start gap-2 rounded-lg border border-yellow-500/25 bg-yellow-500/10 p-3" data-adjustment-request>
            <MessageSquareWarning className="h-4 w-4 text-yellow-300 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-yellow-300 text-xs font-semibold uppercase tracking-wide mb-1">Pedido de ajuste do revisor</p>
              <p className="text-yellow-100/90 text-sm whitespace-pre-wrap">{shown.adjustmentRequest}</p>
            </div>
          </div>
        )}

        {shown.missingRequested.length > 0 && (
          <div className="flex items-start gap-2 rounded-lg border border-orange-500/40 bg-orange-500/10 p-3" role="alert" data-missing-requested>
            <AlertTriangle className="h-4 w-4 text-orange-300 flex-shrink-0 mt-0.5" />
            <p className="text-orange-100 text-sm">
              Citado no seu pedido e não encontrado na versão {shown.versionNo}: {shown.missingRequested.join('; ')}. Confira antes de aprovar.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-[1fr_12rem] gap-4">
          <div className="space-y-3">
            <div className="rounded-lg p-4 max-h-96 overflow-y-auto" style={{ backgroundColor: '#0a192f' }} data-preview-text>
              {parsed && parsed.documento !== null
                ? <div className="text-gray-200 text-sm leading-relaxed whitespace-pre-wrap">{parsed.documento}</div>
                : <p className="text-gray-500 text-sm" data-no-preview>
                    {isTxt(shown.fileName) ? 'Prévia não carregada para esta versão antiga.' : 'Prévia indisponível para este formato'}
                    {shown.fileName ? ` (${shown.fileName})` : ''}. Baixe o arquivo para ler.
                  </p>}
            </div>
            {parsed && parsed.notas && (
              <div className="rounded-lg border border-blue-400/25 bg-blue-500/5 p-3 max-h-60 overflow-y-auto" data-preview-notes>
                <div className="flex items-center gap-1.5 text-blue-200 text-xs font-semibold uppercase tracking-wide mb-2">
                  <StickyNote className="h-3.5 w-3.5" /> Notas ao advogado (não exportadas)
                </div>
                <div className="text-blue-100/90 text-sm leading-relaxed whitespace-pre-wrap">{parsed.notas}</div>
              </div>
            )}
          </div>

          <ul className="space-y-1.5" data-version-list aria-label="Versões">
            {versions.map((v, i) => {
              const active = v.id === shown.id
              return (
                <li key={v.id}>
                  <button type="button" onClick={() => setSelectedId(v.id)} data-version-item={v.versionNo} aria-current={active ? 'true' : undefined}
                    className={`w-full text-left rounded-lg px-3 py-2 border transition-colors ${active ? 'border-[#d4af37]/60 bg-[#d4af37]/10' : 'border-white/10 hover:bg-white/5'}`}>
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-white">
                      <FileText className="h-3.5 w-3.5 text-gray-500" /> v{v.versionNo}
                      {i === 0 && <span className="text-[10px] font-semibold text-green-300">atual</span>}
                    </span>
                    <span className="block text-[11px] text-gray-500">{fmt(v.createdAt)}</span>
                    <span className="block text-[11px] text-gray-400">{ORIGIN_LABELS[v.origin]}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </CardContent>
    </Card>
  )
}
