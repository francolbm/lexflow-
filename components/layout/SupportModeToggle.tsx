'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LifeBuoy, Loader2 } from 'lucide-react'

// "Modo Suporte" do super-admin: a tela admin é só leitura; ligar exige um motivo (vai para o audit_log) e dura 1 h.
export function SupportModeToggle() {
  const router = useRouter()
  const [enabled, setEnabled] = useState(false)
  const [reason, setReason] = useState('')
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/admin/modo-suporte').then((r) => r.json()).then((d) => setEnabled(!!d.enabled)).catch(() => undefined)
  }, [])

  async function submit(next: boolean) {
    setBusy(true); setError('')
    const res = await fetch('/api/admin/modo-suporte', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ enabled: next, reason }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) setError(data.error || 'Não foi possível alterar o Modo Suporte.')
    else { setEnabled(next); setAsking(false); setReason(''); router.refresh() }
    setBusy(false)
  }

  return (
    <div className="px-3 pb-3" data-support-toggle>
      {enabled ? (
        <button type="button" onClick={() => submit(false)} disabled={busy}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium bg-red-500/15 text-red-300 border border-red-500/30">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LifeBuoy className="h-4 w-4" />}
          Modo Suporte ATIVO — desligar
        </button>
      ) : asking ? (
        <div className="space-y-2">
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motivo da intervenção (obrigatório)..."
            className="w-full rounded-lg bg-white/5 border border-white/20 text-white text-xs p-2 min-h-[64px] placeholder:text-gray-500" />
          {error && <p className="text-red-400 text-xs">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => { setAsking(false); setError('') }} className="px-3 py-1.5 text-xs text-gray-400">Cancelar</button>
            <button type="button" onClick={() => submit(true)} disabled={busy || reason.trim().length < 10}
              className="flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-40" style={{ backgroundColor: '#d4af37', color: '#060f1e' }}>
              Ativar por 1 hora
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setAsking(true)}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-gray-400 hover:text-white hover:bg-white/5">
          <LifeBuoy className="h-4 w-4" /> Modo Suporte
        </button>
      )}
    </div>
  )
}
