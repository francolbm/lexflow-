'use client'

import { Button } from '@/components/ui/button'

export const REDO_CONFIRM_TEXT =
  'Esta ação vai descartar os ajustes solicitados anteriormente e gerar uma nova peça usando apenas o briefing original. Deseja continuar?'

interface Props {
  open: boolean
  onConfirm: () => void
  onCancel: () => void
}

// Confirmação do "Refazer do zero" (a IA parte só do briefing, sem os ajustes anteriores).
export function ConfirmRedoDialog({ open, onConfirm, onCancel }: Props) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="redo-title" data-confirm-redo>
      <div className="w-full max-w-md rounded-xl border border-white/10 p-6 space-y-4" style={{ backgroundColor: '#112240' }}>
        <h2 id="redo-title" className="text-white text-base font-semibold">Refazer do zero?</h2>
        <p className="text-gray-300 text-sm leading-relaxed" data-confirm-text>{REDO_CONFIRM_TEXT}</p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onCancel} className="border-white/20 text-gray-300" data-redo-cancel>Cancelar</Button>
          <Button onClick={onConfirm} className="gold-btn font-semibold" data-redo-confirm>Sim, refazer do zero</Button>
        </div>
      </div>
    </div>
  )
}
