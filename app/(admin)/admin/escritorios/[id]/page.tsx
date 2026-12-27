import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DemandStatusBadge } from '@/components/demandas/DemandStatusBadge'
import {
  isPlatformStaff, SUBSCRIPTION_STATUS_LABELS, normalizeSubscriptionStatus,
  demandTypeLabel, type PlanCode, type SubscriptionStatus, type DemandStatus,
} from '@/lib/types'
import { getDemandUsage, fmtResetDate } from '@/lib/quota'
import { GrantDemandasButton } from '@/components/admin/escritorio/GrantDemandasButton'
import { ResetSenhaButton } from '@/components/admin/escritorio/ResetSenhaButton'
import { OrgNotesSection } from '@/components/admin/escritorio/OrgNotesSection'
import { ArrowLeft, Building2, Users, FileText, Activity, ChevronRight, Mail, IdCard, MapPin, Calendar } from 'lucide-react'

export const dynamic = 'force-dynamic'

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

const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })

const AUDIT_LABELS: Record<string, string> = {
  demand_created: 'Demanda criada',
  demand_status_changed: 'Status da demanda alterado',
  demand_deleted: 'Demanda excluída',
  support_note_created: 'Nota interna adicionada',
  support_note_deleted: 'Nota interna removida',
  demand_grant_created: 'Demandas extras concedidas',
  owner_password_reset_sent: 'Reset de senha enviado ao dono',
  subscription_created: 'Assinatura criada',
  subscription_updated: 'Assinatura atualizada',
  member_created: 'Membro adicionado',
  member_removed: 'Membro removido',
  member_linked: 'Membro vinculado (conta existente)',
}

export default async function EscritorioDetalhePage({ params }: { params: { id: string } }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!isPlatformStaff(profile?.role)) redirect('/dashboard')

  const db = createServiceClient()

  const [orgRes, subRes, enderecoRes, ownerRes, usage, membersRes, demandsRes, auditRes, notesRes] = await Promise.all([
    db.from('organizations').select('*').eq('id', params.id).maybeSingle(),
    db.from('subscriptions').select('*').eq('organization_id', params.id).maybeSingle(),
    db.from('endereco').select('*').eq('organization_id', params.id).maybeSingle(),
    db.from('organizations').select('owner_user_id').eq('id', params.id).maybeSingle().then(async r => {
      const ownerId = r.data?.owner_user_id
      if (!ownerId) return { data: null }
      return db.from('profiles').select('id, full_name, email, oab_number, oab_uf, cpf').eq('id', ownerId).maybeSingle()
    }),
    getDemandUsage(db, params.id),
    db.from('organization_members')
      .select('id, role, status, created_at, profiles(id, full_name, email, oab_number, oab_uf)')
      .eq('organization_id', params.id)
      .order('created_at', { ascending: true }),
    db.from('demands')
      .select('id, title, demand_type, status, urgency, created_at, profiles!demands_created_by_fkey(full_name)')
      .eq('organization_id', params.id)
      .order('created_at', { ascending: false })
      .limit(10),
    db.from('audit_logs')
      .select('id, action, created_at, user_id, new_data, profiles(full_name)')
      .eq('organization_id', params.id)
      .gte('created_at', new Date(Date.now() - 30 * 86400000).toISOString())
      .order('created_at', { ascending: false })
      .limit(50),
    db.from('org_support_notes')
      .select('id, body, created_at, author_user_id, profiles:profiles!org_support_notes_author_user_id_fkey(full_name)')
      .eq('organization_id', params.id)
      .order('created_at', { ascending: false }),
  ])

  const org = orgRes.data
  if (!org) redirect('/admin/escritorios')

  const sub = subRes.data
  const endereco = enderecoRes.data
  const owner = ownerRes.data
  const members = membersRes.data || []
  const demands = demandsRes.data || []
  const auditLogs = auditRes.data || []
  const rawNotes = notesRes.data || []
  const notes = rawNotes.map((n: any) => ({
    id: n.id,
    body: n.body,
    author_name: n.profiles?.full_name || 'Staff',
    created_at: n.created_at,
  }))

  const status = normalizeSubscriptionStatus(sub?.status)
  const plan = (sub?.plan_code as PlanCode) || 'start'

  return (
    <div className='px-4 sm:px-6 lg:px-8 py-8' style={{ minHeight: '100vh', backgroundColor: '#060f1e' }}>
      <div className='max-w-6xl mx-auto'>
        <Link href='/admin/escritorios' className='inline-flex items-center gap-1 text-sm text-gray-400 hover:text-white mb-4'>
          <ArrowLeft className='h-4 w-4' /> Voltar para Escritórios
        </Link>

        {/* Cabeçalho */}
        <Card className='border-0 mb-6' style={{ backgroundColor: '#0d1f38' }}>
          <CardContent className='pt-6 pb-5'>
            <div className='flex items-start gap-4'>
              <div className='w-14 h-14 rounded-xl flex items-center justify-center font-bold text-xl' style={{ backgroundColor: '#d4af3720', color: '#d4af37' }}>
                {org.name.charAt(0).toUpperCase()}
              </div>
              <div className='flex-1'>
                <h1 className='text-2xl font-bold text-white'>{org.name}</h1>
                <div className='flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-sm text-gray-400'>
                  {org.cnpj && <span className='flex items-center gap-1'><IdCard className='h-3.5 w-3.5' /> CNPJ {org.cnpj}</span>}
                  {endereco && <span className='flex items-center gap-1'><MapPin className='h-3.5 w-3.5' /> {endereco.cidade}/{endereco.uf}</span>}
                  <span className='flex items-center gap-1'><Calendar className='h-3.5 w-3.5' /> Cadastrado em {fmtDate(org.created_at)}</span>
                </div>
                {owner && (
                  <div className='mt-2 flex items-center gap-1 text-sm text-gray-300'>
                    <Users className='h-3.5 w-3.5 text-gray-500' />
                    <span className='font-medium'>{owner.full_name}</span>
                    <span className='text-gray-500'>·</span>
                    <a href={`mailto:${owner.email}`} className='text-gray-400 hover:text-yellow-300'>{owner.email}</a>
                    {owner.oab_number && <>
                      <span className='text-gray-500'>·</span>
                      <span className='text-gray-400'>OAB/{owner.oab_uf || '—'} {owner.oab_number}</span>
                    </>}
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <div className='grid grid-cols-1 lg:grid-cols-3 gap-6'>
          {/* Coluna esquerda */}
          <div className='lg:col-span-2 space-y-6'>
            {/* Assinatura + ações */}
            <Card className='border-0' style={{ backgroundColor: '#0d1f38' }}>
              <CardContent className='pt-5 pb-5'>
                <h2 className='text-lg font-semibold text-white mb-4'>Assinatura</h2>
                <div className='flex items-center gap-2 mb-3'>
                  <Badge className={`border-0 ${planColors[plan]}`}>Plano {plan.toUpperCase()}</Badge>
                  {status && <Badge className={`border-0 ${statusColors[status] || 'bg-gray-500/20 text-gray-300'}`}>{SUBSCRIPTION_STATUS_LABELS[status]}</Badge>}
                </div>
                {usage && (
                  <div className='mb-4'>
                    <div className='flex justify-between text-sm mb-1'>
                      <span className='text-gray-400'>Demandas usadas</span>
                      <span className='text-white font-semibold'>{usage.used} / {usage.quota}</span>
                    </div>
                    <div className='h-2 bg-white/5 rounded-full overflow-hidden'>
                      <div className='h-full rounded-full' style={{ width: `${Math.min(usage.percent, 100)}%`, backgroundColor: usage.warn ? '#f59e0b' : '#d4af37' }} />
                    </div>
                    <p className='text-xs text-gray-500 mt-1'>Renova em {fmtResetDate(usage.resetsAt)}</p>
                  </div>
                )}
                <div className='flex flex-wrap gap-2 mt-4'>
                  <GrantDemandasButton orgId={org.id} orgName={org.name} />
                  {owner && <ResetSenhaButton orgId={org.id} orgName={org.name} ownerName={owner.full_name || owner.email} />}
                </div>
              </CardContent>
            </Card>

            {/* Membros */}
            <Card className='border-0' style={{ backgroundColor: '#0d1f38' }}>
              <CardContent className='pt-5 pb-5'>
                <div className='flex items-center justify-between mb-3'>
                  <h2 className='text-lg font-semibold text-white flex items-center gap-2'><Users className='h-5 w-5' style={{ color: '#d4af37' }} /> Membros ({members.length})</h2>
                  <Link href={`/admin/escritorios/${org.id}/membros`}>
                    <Button variant='outline' size='sm' className='bg-transparent border-white/25 text-white hover:bg-white/10 hover:text-white text-xs'>Gerenciar</Button>
                  </Link>
                </div>
                {members.length === 0 ? (
                  <p className='text-sm text-gray-500 py-4 text-center'>Sem membros cadastrados.</p>
                ) : (
                  <div className='space-y-2'>
                    {members.map((m: any) => (
                      <div key={m.id} className='flex items-center justify-between rounded-md bg-[#060f1e] px-3 py-2'>
                        <div>
                          <p className='text-sm text-white font-medium'>{m.profiles?.full_name || '—'}</p>
                          <p className='text-xs text-gray-500'>{m.profiles?.email}{m.profiles?.oab_number && ` · OAB/${m.profiles.oab_uf || '—'} ${m.profiles.oab_number}`}</p>
                        </div>
                        <Badge className='border-0 bg-blue-500/20 text-blue-300 text-xs'>{m.role}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Últimas demandas */}
            <Card className='border-0' style={{ backgroundColor: '#0d1f38' }}>
              <CardContent className='pt-5 pb-5'>
                <h2 className='text-lg font-semibold text-white mb-3 flex items-center gap-2'><FileText className='h-5 w-5' style={{ color: '#d4af37' }} /> Últimas 10 demandas</h2>
                {demands.length === 0 ? (
                  <p className='text-sm text-gray-500 py-4 text-center'>Nenhuma demanda ainda.</p>
                ) : (
                  <div className='space-y-2'>
                    {demands.map((d: any) => (
                      <Link key={d.id} href={`/admin/demandas/${d.id}`} className='block rounded-md bg-[#060f1e] px-3 py-2 hover:bg-[#0a1a30] transition-colors'>
                        <div className='flex items-center justify-between gap-2'>
                          <div className='min-w-0 flex-1'>
                            <p className='text-sm text-white font-medium truncate'>{d.title}</p>
                            <p className='text-xs text-gray-500 mt-0.5'>{demandTypeLabel(d.demand_type)} · {(d.profiles as any)?.full_name || '—'} · {fmtDate(d.created_at)}</p>
                          </div>
                          <DemandStatusBadge status={d.status as DemandStatus} />
                          <ChevronRight className='h-4 w-4 text-gray-600' />
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Timeline / Audit logs */}
            <Card className='border-0' style={{ backgroundColor: '#0d1f38' }}>
              <CardContent className='pt-5 pb-5'>
                <h2 className='text-lg font-semibold text-white mb-3 flex items-center gap-2'><Activity className='h-5 w-5' style={{ color: '#d4af37' }} /> Atividade (últimos 30 dias)</h2>
                {auditLogs.length === 0 ? (
                  <p className='text-sm text-gray-500 py-4 text-center'>Sem eventos no período.</p>
                ) : (
                  <div className='space-y-1.5'>
                    {auditLogs.map((a: any) => (
                      <div key={a.id} className='flex items-start gap-3 text-xs rounded px-2 py-1.5 hover:bg-white/5'>
                        <span className='text-gray-500 font-mono shrink-0 w-28'>{fmtDateTime(a.created_at)}</span>
                        <span className='text-gray-300 flex-1'>{AUDIT_LABELS[a.action] || a.action}</span>
                        <span className='text-gray-500 shrink-0'>{a.profiles?.full_name || '—'}</span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Coluna direita — notas internas */}
          <div className='lg:col-span-1'>
            <Card className='border-0 sticky top-6' style={{ backgroundColor: '#0d1f38' }}>
              <CardContent className='pt-5 pb-5'>
                <OrgNotesSection orgId={org.id} initialNotes={notes} currentUserId={user.id} />
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}
