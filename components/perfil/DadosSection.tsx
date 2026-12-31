'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { createClient } from '@/lib/supabase/client'
import { formatPhone } from '@/lib/perfil'
import { UFS } from '@/lib/br-format'
import { parseOab } from '@/lib/oab'
import type { PerfilData } from './PerfilSections'

const field = 'mt-1 bg-white/5 border-white/10 text-white'
const readOnly = 'mt-1 bg-white/5 border-white/10 text-gray-400'

export function DadosSection({ profile, roleLabel }: { profile: PerfilData; roleLabel: string | null }) {
  const router = useRouter()
  const toast = useToast()
  const [fullName, setFullName] = useState(profile.fullName)
  const [phone, setPhone] = useState(formatPhone(profile.phone))
  const [saving, setSaving] = useState(false)
  const [oabNumber, setOabNumber] = useState(profile.oabNumber ?? '')
  const [oabUf, setOabUf] = useState(profile.oabUf ?? '')
  const [savingOab, setSavingOab] = useState(false)
  const oabChanged = oabNumber.trim() !== (profile.oabNumber ?? '') || oabUf !== (profile.oabUf ?? '')

  // OAB passa pela API (o navegador não escreve essas colunas). Sem número E UF a pessoa não abre demandas.
  async function saveOab() {
    const parsed = parseOab({ number: oabNumber, uf: oabUf })
    if (!parsed.ok || parsed.empty) {
      toast.add({ type: 'error', title: parsed.ok ? 'Informe o número e a UF da OAB' : parsed.error })
      return
    }
    setSavingOab(true)
    const res = await fetch('/api/perfil/oab', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ oabNumber: parsed.oab_number, oabUf: parsed.oab_uf }),
    })
    const json = await res.json().catch(() => null) as { error?: string } | null
    setSavingOab(false)
    if (!res.ok) {
      toast.add({ type: 'error', title: 'Não foi possível salvar a OAB', description: json?.error })
      return
    }
    setOabNumber(parsed.oab_number)
    toast.add({ title: 'OAB salva' })
    router.refresh() // libera o botão Nova Solicitação
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const name = fullName.trim().replace(/\s+/g, ' ')
    const digits = phone.replace(/\D/g, '')
    if (name.length < 3) {
      toast.add({ type: 'error', title: 'Informe seu nome completo' })
      return
    }
    if (digits && digits.length !== 10 && digits.length !== 11) {
      toast.add({ type: 'error', title: 'Telefone incompleto', description: 'Use o formato (11) 91234-5678.' })
      return
    }
    setSaving(true)
    // Só nome e telefone são editáveis pelo navegador (grant por coluna em profiles)
    const { error } = await createClient().from('profiles')
      .update({ full_name: name, phone: digits ? formatPhone(digits) : null })
      .eq('id', profile.id)
    setSaving(false)
    if (error) {
      toast.add({ type: 'error', title: 'Não foi possível salvar', description: 'Tente novamente em instantes.' })
      return
    }
    setFullName(name)
    toast.add({ title: 'Dados salvos' })
    router.refresh() // nome novo na barra lateral
  }

  const memberSince = new Date(profile.createdAt).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  const oab = profile.oabNumber ? `${profile.oabNumber}${profile.oabUf ? ` / ${profile.oabUf}` : ''}` : 'Não informada'
  const oabIncomplete = !profile.oabNumber?.trim() || !profile.oabUf?.trim()

  return (
    <form onSubmit={save} className="space-y-4">
      <div>
        <Label htmlFor="fullName" className="text-gray-300 text-sm">Nome completo</Label>
        <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={120} className={field} />
        <p className="mt-1 text-xs text-gray-500">Membro desde {memberSince}</p>
      </div>
      <div>
        <Label htmlFor="phone" className="text-gray-300 text-sm">Telefone</Label>
        <Input
          id="phone" inputMode="tel" placeholder="(11) 91234-5678" value={phone}
          onChange={(e) => setPhone(formatPhone(e.target.value))} className={field}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="email" className="text-gray-300 text-sm">E-mail</Label>
          <Input id="email" value={profile.email} readOnly disabled className={readOnly} />
        </div>
        {profile.oabVerified ? (
          <div>
            <Label htmlFor="oab" className="text-gray-300 text-sm">OAB</Label>
            <Input id="oab" value={oab} readOnly disabled className={readOnly} />
            <p className="mt-1 text-xs text-gray-500">Verificada. Para alterar, fale com o suporte.</p>
          </div>
        ) : (
          <div data-oab-edit>
            <Label htmlFor="oabNumber" className="text-gray-300 text-sm">OAB</Label>
            <div className="mt-1 flex gap-2">
              <Input
                id="oabNumber" inputMode="numeric" placeholder="123456" value={oabNumber} maxLength={12}
                onChange={(e) => setOabNumber(e.target.value)} className="flex-1 bg-white/5 border-white/10 text-white"
              />
              <select
                id="oabUf" aria-label="UF da OAB" value={oabUf} onChange={(e) => setOabUf(e.target.value)}
                className="w-20 rounded-md border border-white/10 bg-[#0a192f] px-2 text-sm text-white"
              >
                <option value="">UF</option>
                {UFS.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
              </select>
              <Button type="button" onClick={saveOab} disabled={savingOab || !oabChanged} variant="outline" className="shrink-0">
                {savingOab ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar OAB'}
              </Button>
            </div>
            {oabIncomplete && (
              <p className="mt-1 text-xs text-yellow-400">Sem número e UF da OAB você não abre nem encaminha demandas.</p>
            )}
          </div>
        )}
        <div className="sm:col-span-2">
          <Label htmlFor="papel" className="text-gray-300 text-sm">Papel</Label>
          <Input id="papel" value={roleLabel ?? '—'} readOnly disabled className={readOnly} />
        </div>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={saving} className="gold-btn font-semibold">
          {saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Salvando…</> : 'Salvar'}
        </Button>
      </div>
    </form>
  )
}
