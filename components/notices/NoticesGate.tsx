'use client'

import { useEffect, useState, useCallback } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Megaphone, Loader2 } from 'lucide-react'

interface Notice { id: string; title: string; body: string; created_at: string }

const fmt = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })

// Montado em todo layout logado. No mount faz GET /api/notices/next; se vier aviso,
// abre popup. Botão "Marquei como lido" grava via POST /api/notices/[id]/read e,
// se houver próximo aviso na fila, abre-o em seguida.
export function NoticesGate() {
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busy, setBusy] = useState(false)

  const loadNext = useCallback(async () => {
    const r = await fetch('/api/notices/next', { cache: 'no-store' })
    if (!r.ok) return
    const { notice: n } = await r.json() as { notice: Notice | null }
    setNotice(n)
  }, [])

  useEffect(() => { loadNext() }, [loadNext])

  const confirmRead = async () => {
    if (!notice) return
    setBusy(true)
    await fetch(`/api/notices/${notice.id}/read`, { method: 'POST' })
    setBusy(false)
    setNotice(null)
    await loadNext()
  }

  if (!notice) return null

  return (
    <Dialog open={!!notice} onOpenChange={() => {}}>
      <DialogContent className='border-0 max-w-lg' style={{ backgroundColor: '#0d1f38' }}>
        <DialogHeader>
          <div className='flex items-center gap-2 mb-1'>
            <Megaphone className='h-5 w-5' style={{ color: '#d4af37' }} />
            <span className='text-xs text-gray-500 uppercase tracking-wide'>Aviso da PennaJus · {fmt(notice.created_at)}</span>
          </div>
          <DialogTitle className='text-white text-lg'>{notice.title}</DialogTitle>
        </DialogHeader>
        <div className='text-gray-200 text-sm whitespace-pre-wrap max-h-[60vh] overflow-y-auto'>
          {notice.body}
        </div>
        <DialogFooter>
          <Button className='bg-yellow-500 text-[#060f1e] hover:bg-yellow-400 font-semibold' onClick={confirmRead} disabled={busy}>
            {busy ? <Loader2 className='h-4 w-4 animate-spin' /> : 'Marquei como lido'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
