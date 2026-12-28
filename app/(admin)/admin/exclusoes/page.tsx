import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createServerClient } from '@supabase/ssr'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ArchiveDemandButton } from '@/components/admin/exclusoes/ArchiveDemandButton'
import { canAccessAdminPanel, demandTypeLabel } from '@/lib/types'
import { ChevronRight, Archive, Clock } from 'lucide-react'

export default async function AdminExclusoesPage({
  searchParams,
}: {
  searchParams: { filtro?: 'pendentes' | 'arquivadas' }
}) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile || !canAccessAdminPanel(profile.role)) redirect('/dashboard')

  const filtro = searchParams.filtro === 'arquivadas' ? 'arquivadas' : 'pendentes'

  const service = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll() { return [] }, setAll() {} } }
  )

  let query = service
    .from('demands')
    .select('id, title, demand_type, status, created_at, archived_at, archive_note, archived_by, created_by, organization_id')

  if (filtro === 'pendentes') {
    query = query.eq('status', 'deletion_requested').is('archived_at', null).order('created_at', { ascending: false })
  } else {
    query = query.not('archived_at', 'is', null).order('archived_at', { ascending: false }).limit(200)
  }

  const { data: demands } = await query

  const orgIds = Array.from(new Set((demands ?? []).map(d => d.organization_id).filter(Boolean)))
  const userIds = Array.from(new Set([
    ...(demands ?? []).map(d => d.created_by).filter(Boolean),
    ...(demands ?? []).map(d => d.archived_by).filter(Boolean),
  ]))

  const [orgsResult, profilesResult, commentsResult] = await Promise.all([
    orgIds.length ? service.from('organizations').select('id, name').in('id', orgIds) : Promise.resolve({ data: [] as any[] }),
    userIds.length ? service.from('profiles').select('id, full_name, email').in('id', userIds) : Promise.resolve({ data: [] as any[] }),
    filtro === 'pendentes' && demands && demands.length
      ? service.from('comments').select('demand_id, body, created_at').in('demand_id', demands.map(d => d.id)).ilike('body', '[SOLICITACAO DE EXCLUSAO]%').order('created_at', { ascending: false })
      : Promise.resolve({ data: [] as any[] }),
  ])

  const orgsById = new Map((orgsResult.data ?? []).map((o: any) => [o.id, o]))
  const profilesById = new Map((profilesResult.data ?? []).map((p: any) => [p.id, p]))
  const reasonByDemand = new Map<string, string>()
  for (const c of commentsResult.data ?? []) {
    if (!reasonByDemand.has(c.demand_id)) {
      reasonByDemand.set(c.demand_id, c.body.replace(/^\[SOLICITACAO DE EXCLUSAO\]\s*/, ''))
    }
  }

  function fmtDate(iso: string | null) {
    if (!iso) return '—'
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date(iso))
  }

  return (
    <div className="p-4 md:p-8 space-y-6" style={{ backgroundColor: '#0a192f', minHeight: '100vh' }}>
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Archive className="h-6 w-6" style={{ color: '#d4af37' }} />
          Exclusões solicitadas
        </h1>
        <p className="text-gray-400 text-sm mt-1">Gerenciar pedidos de exclusão de demandas. Ao arquivar, a demanda some do painel do advogado mas fica no histórico por 5 anos.</p>
      </div>

      <div className="flex items-center gap-2">
        <Link href="/admin/exclusoes?filtro=pendentes">
          <Badge variant="outline" className={`cursor-pointer px-3 py-1.5 ${filtro === 'pendentes' ? 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40' : 'text-gray-400 border-white/10 hover:border-white/30'}`}>
            A excluir
          </Badge>
        </Link>
        <Link href="/admin/exclusoes?filtro=arquivadas">
          <Badge variant="outline" className={`cursor-pointer px-3 py-1.5 ${filtro === 'arquivadas' ? 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40' : 'text-gray-400 border-white/10 hover:border-white/30'}`}>
            Já arquivadas
          </Badge>
        </Link>
      </div>

      <Card className="border-0" style={{ backgroundColor: '#0d1f38' }}>
        <CardContent className="p-0">
          {!demands || demands.length === 0 ? (
            <div className="text-center py-16">
              <Archive className="h-10 w-10 text-gray-700 mx-auto mb-3" />
              <p className="text-gray-400 font-medium">
                {filtro === 'pendentes' ? 'Nenhum pedido de exclusão pendente' : 'Nenhuma demanda arquivada ainda'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              {demands.map((demand) => {
                const org = orgsById.get(demand.organization_id) as any
                const requester = profilesById.get(demand.created_by) as any
                const archiver = demand.archived_by ? profilesById.get(demand.archived_by) as any : null
                const reason = reasonByDemand.get(demand.id)

                return (
                  <div key={demand.id} className="p-5 hover:bg-white/5 transition-colors">
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <Link href={`/admin/demandas/${demand.id}`} className="text-white font-medium hover:text-yellow-300 transition-colors">
                            {demand.title}
                          </Link>
                          <span className="text-gray-600 text-xs font-mono">#{demand.id.slice(0, 8)}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-400">
                          <span>{org?.name || '—'}</span>
                          <span className="text-gray-700">·</span>
                          <span>{demandTypeLabel(demand.demand_type)}</span>
                          <span className="text-gray-700">·</span>
                          <span>Pedido por <span className="text-gray-300">{requester?.full_name || requester?.email || '—'}</span></span>
                          <span className="text-gray-700">·</span>
                          <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{fmtDate(demand.created_at)}</span>
                        </div>
                      </div>
                      <div className="flex-shrink-0">
                        {filtro === 'pendentes' ? (
                          <ArchiveDemandButton demandId={demand.id} demandTitle={demand.title} variant="compact" />
                        ) : (
                          <Link href={`/admin/demandas/${demand.id}`} className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-white">
                            Abrir ficha <ChevronRight className="h-3 w-3" />
                          </Link>
                        )}
                      </div>
                    </div>

                    {filtro === 'pendentes' && reason && (
                      <div className="bg-[#060f1e] border border-white/5 rounded-md p-3 mt-2">
                        <p className="text-xs text-gray-500 mb-1">Motivo informado pelo advogado:</p>
                        <p className="text-sm text-gray-200 whitespace-pre-wrap">{reason}</p>
                      </div>
                    )}

                    {filtro === 'arquivadas' && (
                      <div className="bg-[#060f1e] border border-white/5 rounded-md p-3 mt-2 space-y-1">
                        <div className="flex items-center gap-2 text-xs text-gray-400">
                          <Archive className="h-3 w-3" />
                          Arquivada em <span className="text-gray-200">{fmtDate(demand.archived_at)}</span> por <span className="text-gray-200">{archiver?.full_name || archiver?.email || '—'}</span>
                        </div>
                        {demand.archive_note && (
                          <p className="text-sm text-gray-300 italic mt-1">"{demand.archive_note}"</p>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
