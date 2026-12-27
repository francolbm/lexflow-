'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Users, Settings, Search, Building2 } from 'lucide-react'
import {
  SUBSCRIPTION_STATUS_LABELS, normalizeSubscriptionStatus,
  type PlanCode, type SubscriptionStatus,
} from '@/lib/types'

export interface OrgRow {
  id: string
  name: string
  slug: string
  created_at: string
  owner_name: string | null
  owner_email: string | null
  sub_plan: PlanCode | null
  sub_status: string | null
  members_count: number
  cnpj: string | null
  razao_social: string | null
  full_address: string | null
  usage_used: number | null
  usage_quota: number | null
  usage_percent: number | null
  usage_warn: boolean
  usage_resets_at: string | null
}

const planColors: Record<PlanCode, string> = {
  start: 'bg-gray-500/20 text-gray-300',
  pro: 'bg-yellow-500/20 text-yellow-300',
  premium: 'bg-purple-500/20 text-purple-300',
}
const statusColors: Partial<Record<SubscriptionStatus, string>> = {
  active: 'bg-green-500/20 text-green-400',
  trialing: 'bg-blue-500/20 text-blue-300',
  past_due: 'bg-orange-500/20 text-orange-400',
  canceled: 'bg-red-500/20 text-red-400',
}

const fmtResetDate = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })

const stripNonDigits = (s: string) => s.replace(/\D+/g, '')

export function OrgsGrid({ rows }: { rows: OrgRow[] }) {
  const [q, setQ] = useState('')

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    if (!term) return rows
    const termDigits = stripNonDigits(term)
    return rows.filter(r => {
      const name = r.name.toLowerCase()
      const razao = (r.razao_social || '').toLowerCase()
      const cnpj = r.cnpj || ''
      const cnpjDigits = stripNonDigits(cnpj)
      if (name.includes(term) || razao.includes(term)) return true
      if (termDigits && cnpjDigits.includes(termDigits)) return true
      return false
    })
  }, [rows, q])

  return (
    <>
      <div className='relative mb-5 w-full'>
        <Search className='absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500' />
        <input
          type='search'
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder='Buscar por nome ou CNPJ...'
          className='w-full rounded-md border border-white/10 bg-[#0d1f38] pl-9 pr-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-yellow-500/40'
        />
      </div>

      {filtered.length === 0 ? (
        <Card className='border-0' style={{ backgroundColor: '#0d1f38' }}>
          <CardContent className='text-center py-16'>
            <Building2 className='h-10 w-10 text-gray-700 mx-auto mb-3' />
            <p className='text-gray-400'>Nenhum escritório encontrado para &ldquo;{q}&rdquo;.</p>
          </CardContent>
        </Card>
      ) : (
        <div className='grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4'>
          {filtered.map(r => {
            const status = normalizeSubscriptionStatus(r.sub_status)
            return (
              <Card key={r.id} className='border-0' style={{ backgroundColor: '#0d1f38' }}>
                <CardContent className='pt-5 pb-5'>
                  <div className='flex items-start justify-between mb-4'>
                    <div className='flex items-center gap-3'>
                      <div className='w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm' style={{ backgroundColor: '#d4af3720', color: '#d4af37' }}>
                        {r.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className='text-white font-semibold text-sm'>{r.name}</p>
                        <p className='text-gray-500 text-xs'>{r.slug}</p>
                      </div>
                    </div>
                    {r.sub_plan && (
                      <Badge className={`text-xs border-0 ${planColors[r.sub_plan] || ''}`}>{r.sub_plan.toUpperCase()}</Badge>
                    )}
                  </div>

                  <div className='space-y-2 text-sm'>
                    <div className='flex justify-between'><span className='text-gray-500'>Responsável</span><span className='text-gray-300 truncate max-w-[150px]'>{r.owner_name || '—'}</span></div>
                    <div className='flex justify-between'><span className='text-gray-500'>E-mail</span><span className='text-gray-300 truncate max-w-[150px]'>{r.owner_email || '—'}</span></div>
                    {r.cnpj && <div className='flex justify-between'><span className='text-gray-500'>CNPJ</span><span className='text-gray-300'>{r.cnpj}</span></div>}
                    {r.razao_social && <div className='flex justify-between'><span className='text-gray-500'>Razão Social</span><span className='text-gray-300 truncate max-w-[150px]'>{r.razao_social}</span></div>}
                    {r.full_address && <div className='flex justify-between'><span className='text-gray-500'>Endereço</span><span className='text-gray-300 truncate max-w-[150px]'>{r.full_address}</span></div>}
                    <div className='flex justify-between'><span className='text-gray-500'>Membros</span><span className='text-gray-300 flex items-center gap-1'><Users className='h-3 w-3' /> {r.members_count}</span></div>
                    {r.sub_plan && r.usage_used !== null && r.usage_quota !== null && (
                      <>
                        <div className='flex justify-between'><span className='text-gray-500'>Demandas usadas</span><span className='text-gray-300'>{r.usage_used} / {r.usage_quota}</span></div>
                        <div className='flex justify-between'>
                          <span className='text-gray-500'>Assinatura</span>
                          <Badge className={`text-xs border-0 ${(status && statusColors[status]) || ''}`}>
                            {status ? SUBSCRIPTION_STATUS_LABELS[status] : (r.sub_status || '—')}
                          </Badge>
                        </div>
                        <div className='mt-3'>
                          <div className='h-1.5 rounded-full' style={{ backgroundColor: '#ffffff10' }}>
                            <div className='h-1.5 rounded-full' style={{ width: `${Math.min(100, r.usage_percent ?? 0)}%`, backgroundColor: r.usage_warn ? '#ef4444' : '#d4af37' }} />
                          </div>
                          <p className='text-gray-600 text-xs mt-1'>{r.usage_percent}% do plano utilizado{r.usage_resets_at ? ` · renova em ${fmtResetDate(r.usage_resets_at)}` : ''}</p>
                        </div>
                      </>
                    )}
                  </div>

                  <div className='mt-4 pt-3 border-t border-white/5 flex items-center justify-between'>
                    <span className='text-xs text-gray-600'>Cadastrado em {new Date(r.created_at).toLocaleDateString('pt-BR')}</span>
                    <Link href={`/admin/escritorios/${r.id}`}>
                      <Button variant='outline' size='sm' className='border-white/20 text-gray-400 hover:text-white text-xs'>
                        <Settings className='h-3 w-3 mr-1' /> Gerenciar
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </>
  )
}
