'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Archive } from 'lucide-react'
import { useRouter } from 'next/navigation'

interface ArchiveDemandButtonProps {
  demandId: string
  demandTitle: string
  variant?: 'default' | 'compact'
}

export function ArchiveDemandButton({ demandId, demandTitle, variant = 'default' }: ArchiveDemandButtonProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleConfirm() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/demandas/${demandId}/archive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Falha ao arquivar')
      }
      setOpen(false)
      setNote('')
      router.refresh()
    } catch (err: any) {
      setError(err.message || 'Erro desconhecido')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Button
        size={variant === 'compact' ? 'sm' : 'default'}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(true) }}
        className="bg-red-900/40 hover:bg-red-900/60 text-red-200 border border-red-800/50"
      >
        <Archive className="h-4 w-4 mr-2" />
        Arquivar
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-[#0d1f38] border-white/10 text-white">
          <DialogHeader>
            <DialogTitle>Arquivar demanda</DialogTitle>
            <DialogDescription className="text-gray-400">
              Aprova a exclusão de <span className="text-white font-medium">{demandTitle}</span>. A demanda some do painel do advogado mas fica no histórico pra auditoria.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-300">Observação interna (opcional)</label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex: Confirmei com o cliente por telefone antes de arquivar."
              className="w-full bg-[#060f1e] border border-white/10 rounded-md p-3 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-yellow-500/50 min-h-[80px]"
              maxLength={2000}
            />
            <p className="text-xs text-gray-600">{note.length}/2000</p>
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={loading} className="border-white/10 text-gray-300 hover:bg-white/5">
              Cancelar
            </Button>
            <Button onClick={handleConfirm} disabled={loading} className="bg-red-700 hover:bg-red-800 text-white">
              {loading ? 'Arquivando...' : 'Confirmar arquivamento'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
