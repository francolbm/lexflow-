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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import { maskCpf, maskPhoneBR, UFS } from '@/lib/br-format'
import { validateInvitePayload, type MemberOrgRole } from '@/lib/member-invite'

const req = <span className="ml-0.5 text-red-400" aria-hidden>*</span>

const ORG_ROLE_LABELS: Record<MemberOrgRole, string> = {
  lawyer: 'Advogado',
  assistant: 'Assistente',
  admin: 'Administrador',
}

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
  const [phone, setPhone] = useState('')
  const [orgRole, setOrgRole] = useState<MemberOrgRole>('lawyer')
  const [oabNumber, setOabNumber] = useState('')
  const [oabUf, setOabUf] = useState('SP')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<InviteResult | null>(null)

  function reset() {
    setFullName('')
    setEmail('')
    setCpf('')
    setPhone('')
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
    const check = validateInvitePayload({ fullName, email, cpf, phone, orgRole, oabNumber, oabUf })
    if (!check.ok) {
      toast.add({ type: 'error', title: 'Dados incompletos', description: check.error })
      return
    }
    setBusy(true)
    try {
      const res = await fetch('/api/escritorio/membros/criar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId, fullName, email, cpf, phone, orgRole, oabNumber, oabUf }),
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
                  Nome completo{req}
                </Label>
                <Input
                  id="inv-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  autoComplete="name"
                  required
                  aria-required
                  className="bg-white/5 border-white/10 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="inv-email" className="text-gray-300 text-sm">
                  E-mail{req}
                </Label>
                <Input
                  id="inv-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                  aria-required
                  className="bg-white/5 border-white/10 text-white"
                />
              </div>
              <div>
                <Label htmlFor="inv-cpf" className="text-gray-300 text-sm">
                  CPF{req}
                </Label>
                <Input
                  id="inv-cpf"
                  value={cpf}
                  onChange={(e) => setCpf(maskCpf(e.target.value))}
                  inputMode="numeric"
                  autoComplete="off"
                  required
                  aria-required
                  className="bg-white/5 border-white/10 text-white"
                />
              </div>
              <div>
                <Label htmlFor="inv-phone" className="text-gray-300 text-sm">
                  Telefone{req}
                </Label>
                <Input
                  id="inv-phone"
                  value={phone}
                  onChange={(e) => setPhone(maskPhoneBR(e.target.value))}
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="(11) 91234-5678"
                  required
                  aria-required
                  className="bg-white/5 border-white/10 text-white placeholder:text-gray-500/60"
                />
              </div>
              <div>
                <Label htmlFor="inv-role" className="text-gray-300 text-sm">
                  Cargo{req}
                </Label>
                <Select value={orgRole} onValueChange={(v) => setOrgRole((v ?? 'lawyer') as MemberOrgRole)}>
                  <SelectTrigger id="inv-role" className="bg-white/5 border-white/10 text-white w-full">
                    <SelectValue>
                      {(v: unknown) => ORG_ROLE_LABELS[v as MemberOrgRole] ?? 'Selecione…'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent
                    className="border-white/15 text-white shadow-xl"
                    style={{ backgroundColor: '#0d1f38' }}
                    alignItemWithTrigger={false}
                  >
                    <SelectItem value="lawyer">Advogado</SelectItem>
                    <SelectItem value="assistant">Assistente</SelectItem>
                    <SelectItem value="admin">Administrador</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {showOabFields && (
                <>
                  <div>
                    <Label htmlFor="inv-oab" className="text-gray-300 text-sm">
                      OAB (número){req}
                    </Label>
                    <Input
                      id="inv-oab"
                      value={oabNumber}
                      onChange={(e) => setOabNumber(e.target.value)}
                      autoComplete="off"
                      required
                      aria-required
                      className="bg-white/5 border-white/10 text-white"
                    />
                  </div>
                  <div>
                    <Label htmlFor="inv-uf" className="text-gray-300 text-sm">
                      UF{req}
                    </Label>
                    <Select value={oabUf} onValueChange={(v) => setOabUf(v ?? '')}>
                      <SelectTrigger id="inv-uf" className="bg-white/5 border-white/10 text-white w-full">
                        <SelectValue>{(v: unknown) => (v as string) || 'UF'}</SelectValue>
                      </SelectTrigger>
                      <SelectContent
                        className="border-white/15 text-white shadow-xl max-h-72"
                        style={{ backgroundColor: '#0d1f38' }}
                        alignItemWithTrigger={false}
                      >
                        {UFS.map((uf) => (
                          <SelectItem key={uf} value={uf}>
                            {uf}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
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
