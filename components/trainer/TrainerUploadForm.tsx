'use client'

import { useRef, useState, type DragEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { LEGAL_AREAS, type LegalArea } from '@/lib/types'
import { UploadCloud, FileText, X } from 'lucide-react'

const GOLD = '#d4af37'
const NAVY_CARD = '#0d1f38'

function formatBytes(n: number) {
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

export function TrainerUploadForm() {
  const [area, setArea] = useState<LegalArea>(LEGAL_AREAS[0].slug)
  const [file, setFile] = useState<File | null>(null)
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragOver(false)
    const dropped = e.dataTransfer.files?.[0]
    if (dropped) setFile(dropped)
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSaved(false)
    if (!file) { setError('Selecione um arquivo PDF ou DOCX.'); return }
    setSubmitting(true)
    try {
      const form = new FormData()
      form.set('file', file)
      form.set('area_of_law', area)
      if (notes.trim()) form.set('notes', notes.trim())
      const res = await fetch('/api/trainer/upload-model', { method: 'POST', body: form })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setError(body.error || `Erro ${res.status}`)
        return
      }
      setSaved(true)
      setFile(null)
      setNotes('')
      if (inputRef.current) inputRef.current.value = ''
      setTimeout(() => window.location.reload(), 900)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section
      className="rounded-2xl overflow-hidden"
      style={{ backgroundColor: NAVY_CARD, border: `1px solid ${GOLD}1a` }}
    >
      {/* Header: um ato formal, não um upload casual */}
      <header className="px-6 pt-6 pb-4 border-b" style={{ borderColor: '#ffffff0d' }}>
        <div className="flex items-baseline gap-3 flex-wrap">
          <h2 className="text-white text-lg font-semibold tracking-tight">Depositar peça autoral</h2>
          <span
            className="text-[11px] font-medium tracking-wide px-2 py-0.5 rounded"
            style={{ color: GOLD, backgroundColor: `${GOLD}1a` }}
          >
            Biblioteca viva
          </span>
        </div>
        <p className="text-gray-400 text-sm mt-1 max-w-xl leading-relaxed">
          Peças suas, assinadas e usadas em casos reais. Vão formar a IA que o PennaJus entrega aos escritórios.
        </p>
      </header>

      <form onSubmit={onSubmit} className="px-6 py-6 space-y-6">
        {/* Área do direito */}
        <div>
          <Label htmlFor="trainer-upload-area" className="text-xs uppercase tracking-wider text-gray-500 mb-2 block">
            Área do direito
          </Label>
          <Select value={area} onValueChange={(v) => setArea(v as LegalArea)} disabled={submitting}>
            <SelectTrigger
              id="trainer-upload-area"
              className="bg-white/5 border-white/15 text-white h-11 focus:ring-2 focus:border-yellow-500/50"
              style={{ boxShadow: 'none' }}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent
              className="text-white shadow-xl"
              style={{ backgroundColor: NAVY_CARD, border: `1px solid ${GOLD}33` }}
            >
              {LEGAL_AREAS.map((a) => (
                <SelectItem
                  key={a.slug}
                  value={a.slug}
                  className="text-white focus:bg-yellow-500/15 focus:text-yellow-200 data-[highlighted]:bg-yellow-500/15 data-[highlighted]:text-yellow-200"
                >
                  {a.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Drop zone — o protagonista */}
        <div>
          <Label className="text-xs uppercase tracking-wider text-gray-500 mb-2 block">
            Arquivo
          </Label>

          {!file ? (
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              onClick={() => inputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click() }}
              className="rounded-xl flex flex-col items-center justify-center text-center cursor-pointer transition-all py-10 px-6"
              style={{
                border: `1.5px dashed ${dragOver ? GOLD : '#ffffff22'}`,
                backgroundColor: dragOver ? `${GOLD}0d` : 'transparent',
              }}
            >
              <UploadCloud
                className="h-8 w-8 mb-3 transition-colors"
                style={{ color: dragOver ? GOLD : '#9aa5b1' }}
              />
              <p className="text-white text-sm font-medium">
                Arraste a peça aqui ou <span style={{ color: GOLD }}>escolha um arquivo</span>
              </p>
              <p className="text-gray-500 text-xs mt-1.5">
                PDF ou DOCX · até 10 MB
              </p>
            </div>
          ) : (
            <div
              className="rounded-xl flex items-center gap-3 px-4 py-3"
              style={{ border: `1px solid ${GOLD}4d`, backgroundColor: `${GOLD}0a` }}
            >
              <div
                className="h-10 w-10 rounded-lg flex items-center justify-center flex-shrink-0"
                style={{ backgroundColor: `${GOLD}1a` }}
              >
                <FileText className="h-5 w-5" style={{ color: GOLD }} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-white text-sm font-medium truncate">{file.name}</div>
                <div className="text-gray-500 text-xs mt-0.5">{formatBytes(file.size)}</div>
              </div>
              <button
                type="button"
                onClick={() => { setFile(null); if (inputRef.current) inputRef.current.value = '' }}
                disabled={submitting}
                className="p-1.5 rounded-md text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
                aria-label="Remover arquivo"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            disabled={submitting}
            className="hidden"
          />
        </div>

        {/* Notas */}
        <div>
          <Label htmlFor="trainer-upload-notes" className="text-xs uppercase tracking-wider text-gray-500 mb-2 block">
            Observações <span className="normal-case tracking-normal text-gray-600">(opcional)</span>
          </Label>
          <Textarea
            id="trainer-upload-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            disabled={submitting}
            placeholder="Contexto da peça: cliente, resultado, fundamentação que você destacaria..."
            className="bg-white/5 border-white/15 text-white placeholder:text-gray-600 resize-none"
          />
        </div>

        {/* Feedback */}
        {error && (
          <div className="text-sm text-red-300 px-3 py-2 rounded-md" style={{ backgroundColor: '#ef44441a', border: '1px solid #ef444433' }}>
            {error}
          </div>
        )}
        {saved && (
          <div className="text-sm px-3 py-2 rounded-md" style={{ color: GOLD, backgroundColor: `${GOLD}14`, border: `1px solid ${GOLD}33` }}>
            Peça depositada. Atualizando a biblioteca.
          </div>
        )}

        {/* Ação */}
        <div className="flex items-center justify-between gap-4 pt-2">
          <p className="text-gray-500 text-xs leading-relaxed max-w-md">
            Ao enviar, você confirma ser o autor desta peça (Lei 9.610/98).
          </p>
          <Button
            type="submit"
            disabled={submitting || !file}
            className="text-black hover:brightness-110 font-medium px-5"
            style={{ backgroundColor: GOLD }}
          >
            {submitting ? 'Enviando...' : 'Depositar peça'}
          </Button>
        </div>
      </form>
    </section>
  )
}
