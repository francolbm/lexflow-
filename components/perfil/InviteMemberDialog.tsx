'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/components/ui/toast'
import { maskCpf, UFS } from '@/lib/br-format'
import { validateInvitePayload, type MemberOrgRole } from '@/lib/member-invite'

const outlineBtn = 'border-white/20 bg-transparent text-white hover:bg-white/10'

interface Props {
  orgId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

type InviteResult = {
  success: boolean
  invited?: boolean
  created?: boolean
  tempPassword?: string | null
  message?: string
  error?: string
}

export function InviteMemberDialog({ orgId, open, onOpenChange }: Props) {
  const router = useRouter()
  const toast = useToast()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [cpf, setCpf] = useState('')
  const [orgRole, setOrgRole] = useState<MemberOrgRole>('lawyer')
  const [oabNumber, setOabNumber] = useState('')
  const [oabUf, setOabUf] = useState('SP')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<InviteResult | null>(null)

  function reset() {
    setFullName('')
    setEmail('')
    setCpf('')
    setOrgRole('lawyer')
    setOabNumber('')
    setOabUf('SP')
    setBusy(false)
    setDone(null)
  }

  function close() {
    if (busy) return
    onOpenChange(false)
    // pequena pausa pra o fade do dialog não mostrar o reset
    setTimeout(reset, 200)
    if (done?.success) router.refresh()
  }

  async function submit() {
    const check = validateInvitePayload({ fullName, email, cpf, orgRole, oabNumber, oabUf })
    if (!check.ok) {
      toast.add({ type: 'error', title: 'Dados incompletos', description: check.error })
      return
    }
    setBusy(true)
    try {
      const res = await fetch('/api/escritorio/membros/criar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId, fullName, email, cpf, orgRole, oabNumber, oabUf }),
      })
      const data: InviteResult = await res.json().catch(() => ({ success: false, error: 'Erro de rede.' }))
      if (!res.ok || !data.success) {
        toast.add({ type: 'error', title: 'Não foi possível cadastrar', description: data.error || 'Tente novamente.' })
        setBusy(false)
        return
      }
      setDone(data)
    } catch (e: unknown) {
      toast.add({ type: 'error', title: 'Erro inesperado', description: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(false)
    }
  }

  function copyPassword() {
    if (!done?.tempPassword) return
    navigator.clipboard.writeText(done.tempPassword)
    toast.add({ title: 'Senha copiada' })
  }

  const showOabFields = orgRole === 'lawyer'

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent className="sm:max-w-md" style={{ backgroundColor: '#112240' }}>
        {done ? (
          <>
            <DialogHeader>
              <DialogTitle className="text-white">Membro cadastrado</DialogTitle>
              <DialogDescription className="text-gray-300">{done.message}</DialogDescription>
            </DialogHeader>
            {done.tempPassword && (
              <div className="rounded-lg border border-[#d4af37]/50 bg-[#d4af37]/10 p-3">
                <p className="mb-2 text-xs text-[#d4af37]">
                  O envio por e-mail ainda não está configurado. Repasse a senha abaixo com segurança.
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 rounded bg-black/40 px-3 py-2 font-mono text-sm text-white">
                    {done.tempPassword}
                  </code>
                  <Button variant="outline" size="sm" onClick={copyPassword} className={outlineBtn}>
                    Copiar
                  </Button>
                </div>
              </div>
            )}
            <DialogFooter>
              <Button onClick={close} className="gold-btn font-semibold">
                Fechar
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="text-white">Convidar membro</DialogTitle>
              <DialogDescription className="text-gray-300">
                O novo membro recebe um link por e-mail para definir a própria senha e entrar no escritório.
              </DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="inv-name" className="text-gray-300 text-sm">
                  Nome completo
                </Label>
                <Input
                  id="inv-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  autoComplete="name"
                  className="bg-white/5 border-white/10 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="inv-email" className="text-gray-300 text-sm">
                  E-mail
                </Label>
                <Input
                  id="inv-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  className="bg-white/5 border-white/10 text-white"
                />
              </div>
              <div>
                <Label htmlFor="inv-cpf" className="text-gray-300 text-sm">
                  CPF
                </Label>
                <Input
                  id="inv-cpf"
                  value={cpf}
                  onChange={(e) => setCpf(maskCpf(e.target.value))}
                  inputMode="numeric"
                  autoComplete="off"
                  className="bg-white/5 border-white/10 text-white"
                />
              </div>
              <div>
                <Label htmlFor="inv-role" className="text-gray-300 text-sm">
                  Cargo
                </Label>
                <select
                  id="inv-role"
                  value={orgRole}
                  onChange={(e) => setOrgRole(e.target.value as MemberOrgRole)}
                  className="h-10 w-full rounded-md border border-white/10 bg-white/5 px-3 text-sm text-white"
                >
                  <option value="lawyer">Advogado</option>
                  <option value="assistant">Assistente</option>
                  <option value="admin">Administrador</option>
                </select>
              </div>
              {showOabFields && (
                <>
                  <div>
                    <Label htmlFor="inv-oab" className="text-gray-300 text-sm">
                      OAB (número)
                    </Label>
                    <Input
                      id="inv-oab"
                      value={oabNumber}
                      onChange={(e) => setOabNumber(e.target.value)}
                      autoComplete="off"
                      className="bg-white/5 border-white/10 text-white"
                    />
                  </div>
                  <div>
                    <Label htmlFor="inv-uf" className="text-gray-300 text-sm">
                      UF
                    </Label>
                    <select
                      id="inv-uf"
                      value={oabUf}
                      onChange={(e) => setOabUf(e.target.value)}
                      className="h-10 w-full rounded-md border border-white/10 bg-white/5 px-3 text-sm text-white"
                    >
                      {UFS.map((uf) => (
                        <option key={uf} value={uf}>
                          {uf}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={close} disabled={busy} className={outlineBtn}>
                Cancelar
              </Button>
              <Button onClick={submit} disabled={busy} className="gold-btn font-semibold">
                {busy ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Enviando…
                  </>
                ) : (
                  'Enviar convite'
                )}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
