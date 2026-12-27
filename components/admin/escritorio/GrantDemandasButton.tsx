'use client'

import { useState } from 'react'
import { Gift, Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

interface Props { orgId: string; orgName: string }

// Dialog com form: amount (1-100) + reason. Chama POST /api/admin/organizations/[id]/grant-demands.
// Grants somam ao quota no mês corrente via org_demand_usage.
export function GrantDemandasButton({ orgId, orgName }: Props) {
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState(5)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const submit = async () => {
    setErro(null)
    const n = Math.trunc(Number(amount))
    if (!Number.isFinite(n) || n < 1 || n > 100) { setErro('Quantidade deve ser entre 1 e 100.'); return }
    if (!reason.trim()) { setErro('Informe o motivo.'); return }
    setBusy(true)
    const r = await fetch(`/api/admin/organizations/${orgId}/grant-demands`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: n, reason: reason.trim() }),
    })
    if (!r.ok) {
      const body = await r.json().catch(() => ({}))
      setErro(body.error ?? 'Falha ao conceder demandas.')
      setBusy(false)
      return
    }
    setBusy(false); setOpen(false); setReason(''); setAmount(5)
    window.location.reload()
  }

  return (
    <>
      <Button
        variant='outline'
        className='bg-transparent border-yellow-500/60 text-yellow-300 hover:bg-yellow-500/15 hover:text-yellow-200'
        onClick={() => setOpen(true)}
      >
        <Gift className='h-4 w-4 mr-1.5' /> Conceder demandas extras
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className='border-0' style={{ backgroundColor: '#0d1f38' }}>
          <DialogHeader>
            <DialogTitle className='text-white'>Conceder demandas extras</DialogTitle>
            <DialogDescription className='text-gray-400'>
              Soma ao limite do escritório <span className='text-yellow-300 font-semibold'>{orgName}</span> apenas no mês corrente. Ação registrada no audit log.
            </DialogDescription>
          </DialogHeader>
          <div className='space-y-4'>
            <div>
              <label className='text-xs text-gray-400 font-medium'>Quantidade (1-100)</label>
              <input
                type='number' min={1} max={100} value={amount}
                onChange={e => setAmount(Number(e.target.value))}
                className='mt-1 w-full rounded-md border border-white/10 bg-[#060f1e] px-3 py-2 text-white placeholder:text-gray-600 focus:outline-none focus:border-yellow-500/60'
              />
            </div>
            <div>
              <label className='text-xs text-gray-400 font-medium'>Motivo</label>
              <textarea
                value={reason}
                onChange={e => setReason(e.target.value)}
                rows={3} maxLength={500}
                placeholder='Ex: bug na geração travou 5 peças em 03/01'
                className='mt-1 w-full rounded-md border border-white/10 bg-[#060f1e] px-3 py-2 text-white placeholder:text-gray-600 focus:outline-none focus:border-yellow-500/60'
              />
              <p className='text-xs text-gray-500 mt-1'>{reason.length}/500</p>
            </div>
            {erro && <p className='text-sm text-red-400'>{erro}</p>}
          </div>
          <DialogFooter>
            <Button variant='outline' className='bg-transparent border-white/25 text-white hover:bg-white/10 hover:text-white' onClick={() => setOpen(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button className='bg-yellow-500 text-[#060f1e] hover:bg-yellow-400 font-semibold' onClick={submit} disabled={busy}>
              {busy ? <Loader2 className='h-4 w-4 animate-spin' /> : 'Conceder'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
