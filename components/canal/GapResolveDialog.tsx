'use client'

import { useState } from 'react'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import type { TrainerGap, GapResolveInput } from '@/lib/types'

const MAX_CHARS = 50_000
type Tab = 'adapted' | 'written_free' | 'ignored'

const TABS: { key: Tab; label: string }[] = [
  { key: 'adapted', label: 'Adaptar com tese minha' },
  { key: 'written_free', label: 'Escrever eu mesmo' },
  { key: 'ignored', label: 'Ignorar' },
]

interface Props {
  gap: TrainerGap
  open: boolean
  onClose: () => void
  onConfirm: (payload: GapResolveInput) => Promise<void>
}

export function GapResolveDialog({ gap, open, onClose, onConfirm }: Props) {
  const confirm = useConfirm()
  const [tab, setTab] = useState<Tab>('adapted')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!open) return null

  const needsText = tab !== 'ignored'
  const canSubmit = !busy && (!needsText || text.trim().length > 0)

  async function submit() {
    setError(null)
    if (tab === 'ignored') {
      const ok = await confirm({
        title: 'Ignorar esta lacuna?',
        message: 'A lacuna continua marcada na peça e você assume o risco de manter o trecho sem apoio nas fontes.',
        confirmLabel: 'Assumir o risco',
        tone: 'danger',
      })
      if (!ok) return
    }
    setBusy(true)
    try {
      await onConfirm(tab === 'ignored' ? { action: 'ignored' } : { action: tab, input: text })
      setText('')
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao resolver lacuna')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="gap-dialog-title">
      <div className="w-full max-w-xl rounded-lg border border-white/10 shadow-2xl" style={{ backgroundColor: '#0d1f38', color: '#e6edf5' }}>
        <div className="px-5 py-4 border-b border-white/10">
          <h2 id="gap-dialog-title" className="text-base font-semibold">Resolver lacuna</h2>
          <p className="mt-2 text-sm text-gray-400 whitespace-pre-wrap">{gap.trecho_recusado}</p>
        </div>
        <div className="flex gap-1 px-5 pt-3" role="tablist">
          {TABS.map(t => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className="rounded-md px-3 py-1.5 text-sm"
              style={tab === t.key ? { backgroundColor: '#d4af37', color: '#060f1e' } : { border: '1px solid rgba(255,255,255,0.1)' }}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="px-5 py-4">
          {needsText ? (
            <>
              <textarea
                value={text}
                maxLength={MAX_CHARS}
                onChange={e => setText(e.target.value)}
                rows={8}
                placeholder={tab === 'adapted' ? 'Cole aqui uma tese sua que resolve este trecho' : 'Escreva aqui o trecho com suas próprias palavras'}
                className="w-full rounded-md border border-white/10 bg-[#060f1e] p-3 text-sm outline-none focus:border-[#d4af37]"
              />
              <p className="mt-1 text-right text-xs text-gray-500">{text.length.toLocaleString('pt-BR')} / {MAX_CHARS.toLocaleString('pt-BR')}</p>
            </>
          ) : (
            <p className="text-sm text-gray-300">A lacuna continua marcada na peça; você assume o risco.</p>
          )}
          {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
        </div>
        <div className="flex justify-end gap-3 border-t border-white/10 px-5 py-3">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-md border border-white/10 px-4 py-2 text-sm hover:bg-white/5">
            Cancelar
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!canSubmit}
            className="rounded-md px-4 py-2 text-sm font-medium disabled:opacity-50"
            style={{ backgroundColor: '#d4af37', color: '#060f1e' }}
          >
            {busy ? 'Enviando...' : tab === 'ignored' ? 'Ignorar' : 'Enviar'}
          </button>
        </div>
      </div>
    </div>
  )
}
