import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { DemandStatusBadge } from '@/components/demandas/DemandStatusBadge'
import { Header } from '@/components/layout/Header'
import { DemandStatus, demandTypeLabel } from '@/lib/types'
import { PlusCircle, FileText, Clock, ChevronRight, Paperclip, Trash2 } from 'lucide-react'
import { DeleteRequestButton } from '@/components/demandas/DeleteRequestButton'
import { NovaDemandaButton } from '@/components/demandas/NovaDemandaButton'
import { oabBlocksCreate } from '@/lib/demand-flow'

export default async function DemandasPage({
  searchParams,
}: {
  searchParams: { status?: string; area?: string; busca?: string }
}) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  const { data: membership } = await supabase
    .from('organization_members')
    .select('organization_id, role')
    .eq('user_id', user.id)
    .eq('status', 'active')
    .single()

  const orgId = membership?.organization_id
  // Dono/advogado sem OAB no perfil vê a lista, mas não abre demanda (mesma regra da API)
  const oabBlocked = oabBlocksCreate(membership?.role, profile)

  let demands: Array<{
    id: string
    title: string
    demand_type: string
    area_of_law: string
    status: DemandStatus
    urgency: string
    created_at: string | null
    due_at: string | null
    file_count: number
    has_deletion_request: boolean
    cliente: { nome: string; cpf_ou_cnpj_formatado: string | null } | null
  }> = []

  if (orgId) {
    let query = supabase
      .from('demands')
      .select('id, title, demand_type, area_of_law, status, urgency, created_at, due_at, cliente:clients(nome, cpf_ou_cnpj_formatado)')
      .eq('organization_id', orgId)
      .is('archived_at', null)
      .order('created_at', { ascending: false })

    if (searchParams.busca) {
      const b = searchParams.busca.trim()
      const digits = b.replace(/\D/g, '')
      const NO_MATCH_UUID = '00000000-0000-0000-0000-000000000000'
      if (digits.length >= 3) {
        // Busca por CPF/CNPJ: acha clientes e filtra demandas pelo cliente_id.
        const { data: matchingClients } = await supabase
          .from('clients').select('id')
          .eq('organization_id', orgId)
          .ilike('cpf_ou_cnpj', `${digits}%`)
          .limit(200)
        const cIds = (matchingClients ?? []).map((c) => c.id)
        query = cIds.length === 0 ? query.eq('id', NO_MATCH_UUID) : query.in('cliente_id', cIds)
      } else {
        // Busca textual: título, nº do processo OU nome do cliente (nome_normalized usa immutable_unaccent).
        // Dentro de .or() do PostgREST, ilike precisa de '*' no lugar de '%'; por segurança fazemos queries
        // separadas e unimos os IDs, evitando ambiguidade de parser com vírgulas em listas.
        const bNormalized = b.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
        const [byText, matchingClients] = await Promise.all([
          supabase.from('demands').select('id')
            .eq('organization_id', orgId)
            .ilike('title', `%${b}%`),
          supabase.from('clients').select('id')
            .eq('organization_id', orgId)
            .ilike('nome_normalized', `%${bNormalized}%`)
            .limit(200),
        ])
        const byTextIds = (byText.data ?? []).map((d) => d.id as string)
        const cIds = (matchingClients.data ?? []).map((c) => c.id as string)
        let byClientIds: string[] = []
        if (cIds.length > 0) {
          const { data: byClient } = await supabase.from('demands').select('id')
            .eq('organization_id', orgId)
            .in('cliente_id', cIds)
          byClientIds = (byClient ?? []).map((d) => d.id as string)
        }
        const allIds = Array.from(new Set([...byTextIds, ...byClientIds]))
        query = allIds.length === 0 ? query.eq('id', NO_MATCH_UUID) : query.in('id', allIds)
      }
    }

    if (searchParams.area) {
      query = query.eq('area_of_law', searchParams.area)
    }
    
    // For status filter, handle deletion_requested specially
    if (searchParams.status === 'deletion_requested') {
      query = query.eq('status', 'deletion_requested')
    } else if (searchParams.status) {
      query = query.eq('status', searchParams.status)
    }

    const { data } = await query
    
    // Get file counts for each demand
    const demandIds = (data || []).map(d => d.id)
    let fileCounts: Record<string, number> = {}
    let deletionRequests: Record<string, boolean> = {}
    
    if (demandIds.length > 0) {
      // Get file counts
      const { data: files } = await supabase
        .from('demand_files')
        .select('demand_id')
        .in('demand_id', demandIds)
      
      files?.forEach(f => {
        fileCounts[f.demand_id] = (fileCounts[f.demand_id] || 0) + 1
      })
    }
    
    // Build demands with all info
    demands = (data || []).map(d => {
      const raw = (d as unknown as { cliente?: { nome: string; cpf_ou_cnpj_formatado: string | null } | { nome: string; cpf_ou_cnpj_formatado: string | null }[] | null }).cliente
      const cl = Array.isArray(raw) ? (raw[0] ?? null) : (raw ?? null)
      return {
        ...d,
        status: d.status as DemandStatus,
        file_count: fileCounts[d.id] || 0,
        has_deletion_request: d.status === 'deletion_requested',
        cliente: cl,
      }
    })
  }

  const statuses: DemandStatus[] = [
    'received', 'in_ai_production', 'in_supervision', 'in_lawyer_review', 'adjustments_requested', 'signature_checkpoint', 'finalized', 'deletion_requested'
  ]

  const urgencyColors: Record<string, string> = {
    low: 'bg-gray-500/20 text-gray-400',
    medium: 'bg-blue-500/20 text-blue-400',
    high: 'bg-orange-500/20 text-orange-400',
    urgent: 'bg-red-500/20 text-red-400',
  }
  const urgencyLabels: Record<string, string> = {
    low: 'Baixa', medium: 'Média', high: 'Alta', urgent: 'Urgente',
  }

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '—'
    return new Date(dateStr).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: '2-digit' })
  }

  return (
    <>
      <Header title="Minhas Demandas" profile={profile} />
      <div className="px-4 sm:px-6 lg:px-8 py-8">
        {/* Page header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-xl font-bold text-white">Todas as Demandas</h2>
            <p className="text-gray-400 text-sm mt-0.5">{demands.length} demanda{demands.length !== 1 ? 's' : ''} encontrada{demands.length !== 1 ? 's' : ''}</p>
          </div>
          <NovaDemandaButton blocked={oabBlocked} className="gold-btn font-semibold gap-2">
            <PlusCircle className="h-4 w-4" />
            <span className="hidden sm:inline">Nova Solicitação</span>
            <span className="sm:hidden">Nova</span>
          </NovaDemandaButton>
        </div>

        {/* Busca ampla */}
        <form action="/demandas" method="get" className="mb-4">
          <input
            type="text"
            name="busca"
            defaultValue={searchParams.busca ?? ''}
            placeholder="Buscar por cliente (nome/CPF/CNPJ) ou título"
            className="w-full rounded-md border border-white/10 bg-[#0a192f] px-3 py-2 text-sm text-white placeholder:text-gray-500"
            data-demandas-busca
          />
          {searchParams.status && <input type="hidden" name="status" value={searchParams.status} />}
          {searchParams.area && <input type="hidden" name="area" value={searchParams.area} />}
        </form>

        {/* Filters */}
        <div className="flex flex-wrap gap-2 mb-6">
          <Link href="/demandas">
            <Badge
              variant="outline"
              className={!searchParams.status ? 'border-yellow-500/50 bg-yellow-500/10 text-yellow-300' : 'border-white/20 text-gray-400 hover:border-white/40 cursor-pointer'}
            >
              Todos
            </Badge>
          </Link>
          {statuses.map(s => (
            <Link key={s} href={`/demandas?status=${s}${searchParams.area ? `&area=${searchParams.area}` : ''}`}>
              <DemandStatusBadge status={s} className={searchParams.status === s ? 'opacity-100' : 'opacity-60 hover:opacity-80 cursor-pointer'} />
            </Link>
          ))}
        </div>

        {/* Demands list */}
        <Card className="border-0" style={{ backgroundColor: '#112240' }}>
          <CardContent className="p-0">
            {demands.length === 0 ? (
              <div className="text-center py-16 px-4">
                <div className="w-14 h-14 rounded-full mx-auto flex items-center justify-center mb-4" style={{ backgroundColor: '#d4af3710' }}>
                  <FileText className="h-7 w-7" style={{ color: '#d4af37' }} />
                </div>
                <p className="text-gray-400 font-medium mb-1">
                  {searchParams.status ? 'Nenhuma demanda com esse status' : 'Nenhuma demanda ainda'}
                </p>
                <p className="text-gray-600 text-sm mb-6">
                  {searchParams.status ? 'Tente outro filtro' : 'Crie sua primeira solicitação'}
                </p>
                <NovaDemandaButton blocked={oabBlocked} className="gold-btn font-semibold">
                  <PlusCircle className="mr-2 h-4 w-4" />
                  Nova Solicitação
                </NovaDemandaButton>
              </div>
            ) : (
              <>
                {/* Table header - desktop */}
                <div className="hidden md:grid grid-cols-[90px_1fr_70px_120px_90px_110px_170px] gap-4 px-6 py-3 border-b border-white/10">
                  <div className="text-gray-500 text-xs font-medium uppercase tracking-wide">ID</div>
                  <div className="text-gray-500 text-xs font-medium uppercase tracking-wide">Título</div>
                  <div className="text-gray-500 text-xs font-medium uppercase tracking-wide text-center">Anexos</div>
                  <div className="text-gray-500 text-xs font-medium uppercase tracking-wide text-center">Tipo</div>
                  <div className="text-gray-500 text-xs font-medium uppercase tracking-wide text-center">Urgência</div>
                  <div className="text-gray-500 text-xs font-medium uppercase tracking-wide text-center">Prazo</div>
                  <div className="text-gray-500 text-xs font-medium uppercase tracking-wide text-center">Ações</div>
                </div>

                {/* Rows */}
                {demands.map((demand, idx) => (
                  <div
                    key={demand.id}
                    className="flex md:grid md:grid-cols-[90px_1fr_70px_120px_90px_110px_170px] gap-2 md:gap-4 items-start md:items-center px-4 md:px-6 py-4 hover:bg-white/5 transition-colors group"
                    style={{ borderTop: idx > 0 ? '1px solid rgba(255,255,255,0.05)' : 'none' }}
                  >
                    <div className="text-gray-500 text-xs font-mono hidden md:block">
                      #{demand.id.slice(0, 8)}
                    </div>
                    <Link href={`/demandas/${demand.id}`} className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        {demand.has_deletion_request && (
                          <span title="Exclusao solicitada"><Trash2 className="h-4 w-4 text-red-400 flex-shrink-0" /></span>
                        )}
                        <p className="text-white text-sm font-medium group-hover:text-yellow-300 transition-colors truncate">
                          {demand.title}
                        </p>
                      </div>
                      {demand.cliente && (
                        <p className="text-gray-500 text-xs mt-0.5 truncate" data-cliente-row>
                          {demand.cliente.nome}{demand.cliente.cpf_ou_cnpj_formatado ? ` · ${demand.cliente.cpf_ou_cnpj_formatado}` : ''}
                        </p>
                      )}
                      <div className="flex items-center gap-2 mt-1 md:hidden">
                        <DemandStatusBadge status={demand.status} hasDeletionRequest={demand.has_deletion_request} />
                        <span className="text-gray-600 text-xs">{demandTypeLabel(demand.demand_type)}</span>
                        <span className="text-gray-500 text-xs flex items-center gap-1">
                          <Paperclip className="h-3 w-3" />
                          {demand.file_count}
                        </span>
                      </div>
                    </Link>
                    <div className="hidden md:flex items-center gap-1.5 justify-center">
                      <Paperclip className="h-4 w-4 text-gray-500" />
                      <span className="text-gray-400 text-sm">{demand.file_count}</span>
                    </div>
                    <div className="text-gray-400 text-sm hidden md:block truncate text-center">
                      {demandTypeLabel(demand.demand_type)}
                    </div>
                    <div className="hidden md:flex justify-center">
                      <Badge variant="outline" className={`text-xs border-0 ${urgencyColors[demand.urgency] || 'bg-gray-500/20 text-gray-400'}`}>
                        {urgencyLabels[demand.urgency] || demand.urgency}
                      </Badge>
                    </div>
                    <div className="hidden md:flex items-center gap-1.5 text-gray-400 text-sm justify-center">
                      <Clock className="h-3.5 w-3.5 text-gray-600" />
                      {formatDate(demand.due_at)}
                    </div>
                    <div className="hidden md:flex items-center gap-2 justify-center">
                      <DemandStatusBadge status={demand.status} hasDeletionRequest={demand.has_deletion_request} />
                      {!demand.has_deletion_request && (
                        <DeleteRequestButton demandId={demand.id} />
                      )}
                      <ChevronRight className="h-4 w-4 text-gray-600 group-hover:text-gray-400" />
                    </div>
                  </div>
                ))}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  )
}
