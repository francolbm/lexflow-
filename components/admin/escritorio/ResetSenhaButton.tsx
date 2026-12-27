'use client'

import { useState } from 'react'
import { KeyRound, Loader2 } from 'lucide-react'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { Button } from '@/components/ui/button'

interface Props { orgId: string; orgName: string; ownerName: string }

// Dispara POST /api/admin/organizations/[id]/reset-password: Supabase envia o e-mail de reset
// para o dono do escritório. Nenhuma senha é exposta no admin.
export function ResetSenhaButton({ orgId, orgName, ownerName }: Props) {
  const confirm = useConfirm()
  const [busy, setBusy] = useState(false)
  const [ok, setOk] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const trigger = async () => {
    const yes = await confirm({
      title: `Resetar senha do dono de "${orgName}"?`,
      message: `Um e-mail de redefinição será enviado para ${ownerName}. A senha atual continua funcionando até o dono clicar no link e escolher uma nova.`,
      confirmLabel: 'Enviar e-mail',
      tone: 'danger',
    })
    if (!yes) return
    setBusy(true); setErro(null); setOk(false)
    const r = await fetch(`/api/admin/organizations/${orgId}/reset-password`, { method: 'POST' })
    if (!r.ok) {
      const body = await r.json().catch(() => ({}))
      setErro(body.error ?? 'Falha ao enviar o e-mail.')
      setBusy(false)
      return
    }
    setBusy(false); setOk(true)
  }

  return (
    <div className='flex items-center gap-2'>
      <Button
        variant='outline'
        className='bg-transparent border-red-500/50 text-red-300 hover:bg-red-500/15 hover:text-red-200'
        onClick={trigger}
        disabled={busy}
      >
        {busy ? <Loader2 className='h-4 w-4 animate-spin mr-1.5' /> : <KeyRound className='h-4 w-4 mr-1.5' />}
        Resetar senha do dono
      </Button>
      {ok && <span className='text-xs text-emerald-400'>E-mail enviado</span>}
      {erro && <span className='text-xs text-red-400'>{erro}</span>}
    </div>
  )
}
