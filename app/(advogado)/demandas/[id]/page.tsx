import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { Header } from '@/components/layout/Header'
import { StatusBadge } from '@/components/demandas/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { DemandStatus, STATUS_LABELS, demandTypeLabel } from '@/lib/types'
import { TIMELINE, timelineIndex } from '@/lib/demand-flow'
import { CommentSection } from '@/components/demandas/CommentSection'
import { OperatorPanel } from '@/components/demandas/OperatorPanel'
import { ReviewerPanel } from '@/components/demandas/ReviewerPanel'
import { FinalDownloadButton } from '@/components/demandas/FinalDownloadButton'
import { DraftPreview } from '@/components/demandas/DraftPreview'
import { AdjustmentBanner } from '@/components/demandas/AdjustmentBanner'
import { adjustmentBannerVersion, buildVersions, isTxt, type DeliveryRow } from '@/lib/draft-versions'
import { GapSidePanel } from '@/components/canal/GapSidePanel'
import type { TrainerGap } from '@/lib/types'
import { DownloadFileButton } from '@/components/demandas/DownloadFileButton'
import {
  FileText, User, Calendar, ChevronLeft,
  AlertTriangle, CheckCircle, Download
} from 'lucide-react'

export default async function DemandaDetailPage({ params, searchParams }: { params: { id: string }; searchParams?: { ajuste?: string | string[] } }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const [{ data: profile }, { data: demand }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    supabase.from('demands').select('*').eq('id', params.id).single(),
  ])

  if (!demand) notFound()

  // Verify access
  const { data: membership } = await supabase
    .from('organization_members')
    .select('organization_id, role, is_reviewer')
    .eq('user_id', user.id)
    .eq('organization_id', demand.organization_id)
    .single()

  if (!membership) notFound()

  // v2: operador = dono/advogado/assistente do escritório; revisor = is_reviewer (só ele pede ajustes, aprova e assina).
  const canOperate = ['admin', 'lawyer', 'assistant'].includes(membership.role as string)
  const canReview = canOperate && !!membership.is_reviewer
  const isFinalized = demand.status === 'finalized'

  // Canal de Lacunas: lacunas abertas desta demanda (RLS isola por advogado)
  const { data: gapRows } = await supabase
    .from('trainer_gaps')
    .select('*')
    .eq('demand_id', params.id)
    .eq('status', 'open')
    .order('created_at', { ascending: true })
  const gaps = (gapRows ?? []) as TrainerGap[]

  // Fetch related data
  const [
    { data: statusHistory },
    { data: deliveries },
    { data: comments },
  ] = await Promise.all([
    supabase
      .from('demand_status_history')
      .select('*, profiles(full_name)')
      .eq('demand_id', params.id)
      .order('created_at', { ascending: true }),
    supabase
      .from('deliveries')
      .select('*, delivery_files(*), profiles!deliveries_delivered_by_fkey(full_name)')
      .eq('demand_id', params.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('comments')
      .select('*, profiles(full_name)')
      .eq('demand_id', params.id)
      .eq('internal_only', false)
      .order('created_at', { ascending: true }),
  ])

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '—'
    return new Date(dateStr).toLocaleDateString('pt-BR', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    })
  }

  const urgencyColors: Record<string, string> = {
    low: 'bg-gray-500/20 text-gray-400 border-0',
    medium: 'bg-blue-500/20 text-blue-400 border-0',
    high: 'bg-orange-500/20 text-orange-400 border-0',
    urgent: 'bg-red-500/20 text-red-400 border-0',
  }
  const urgencyLabels: Record<string, string> = {
    low: 'Baixa', medium: 'Média', high: 'Alta', urgent: 'Urgente',
  }

  const statusOrder = TIMELINE
  const currentStatusIdx = timelineIndex(demand.status as DemandStatus)

  // Assinatura gravada = peça final liberada para download (Camada 3 do cerco)
  const { data: signature } = await supabase.from('demand_signatures').select('id').eq('demand_id', params.id).maybeSingle()
  const finalReady = isFinalized && !!signature

  // Prévia: texto das versões .txt mais recentes (até 10) + pedidos de ajuste do revisor, para casar com as versões "Ajuste aplicado".
  // O acesso já foi checado acima (membro do escritório); o storage é lido com a chave de serviço.
  const texts: Record<string, string> = {}
  if (canOperate && deliveries?.length) {
    const svc = createServiceClient()
    const recent = [...deliveries].sort((a, b) => b.version_no - a.version_no).slice(0, 10)
    await Promise.all(recent.map(async (d) => {
      const f = d.delivery_files?.[0]
      if (!f || !isTxt(f.original_name)) return
      const { data: blob } = await svc.storage.from(f.bucket_name).download(f.storage_path)
      if (blob) texts[d.id] = (await blob.text()).slice(0, 60000)
    }))
  }
  const adjustmentRequests = (statusHistory ?? []).filter((h) => h.new_status === 'adjustments_requested').map((h) => h.notes as string).filter(Boolean)
  // Aviso ao revisor: itens do pedido de ajuste ausentes na versão (gravados no audit_log; lidos com a chave de serviço)
  const missingRequested: Record<string, string[]> = {}
  if (canOperate && deliveries?.length) {
    const { data: logs } = await createServiceClient().from('audit_logs').select('entity_id, new_data')
      .eq('organization_id', demand.organization_id).eq('action', 'ai_apply_adjustment')
      .in('entity_id', deliveries.map((d) => d.id))
    for (const log of logs ?? []) {
      const items = (log.new_data as { requested_values_missing?: string[] } | null)?.requested_values_missing
      if (items?.length) missingRequested[log.entity_id as string] = items
    }
  }
  const versions = canOperate ? buildVersions((deliveries ?? []) as DeliveryRow[], texts, adjustmentRequests, missingRequested) : []
  const latestVersionNo = versions[0]?.versionNo ?? null
  const bannerVersion = adjustmentBannerVersion(searchParams?.ajuste, versions)

  return (
    <>
      <Header title="Detalhe da Demanda" profile={profile} />
      <div className="px-4 sm:px-6 lg:px-8 py-8 max-w-6xl mx-auto">
        {/* Back link */}
        <Link href="/demandas" className="inline-flex items-center gap-1 text-gray-400 hover:text-white text-sm mb-6 transition-colors group">
          <ChevronLeft className="h-4 w-4 group-hover:-translate-x-0.5 transition-transform" />
          Minhas Demandas
        </Link>

        {bannerVersion && <AdjustmentBanner versionNo={bannerVersion} demandId={demand.id} />}

        {/* Header card */}
        <Card className="border-0 mb-6" style={{ backgroundColor: '#112240' }}>
          <CardContent className="pt-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  <StatusBadge status={demand.status as DemandStatus} />
                  <Badge variant="outline" className={urgencyColors[demand.urgency] || 'bg-gray-500/20 text-gray-400 border-0'}>
                    {urgencyLabels[demand.urgency] || demand.urgency}
                  </Badge>
                </div>
                <h1 className="text-white text-xl font-bold">{demand.title}</h1>
                <div className="flex flex-wrap gap-4 mt-3 text-sm text-gray-400">
                  <span className="flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-gray-600" />
                    {demandTypeLabel(demand.demand_type)}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <User className="h-4 w-4 text-gray-600" />
                    {demand.area_of_law}
                  </span>
                  {demand.due_at && (
                    <span className="flex items-center gap-1.5">
                      <Calendar className="h-4 w-4 text-gray-600" />
                      Prazo: {new Date(demand.due_at).toLocaleDateString('pt-BR')}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-col items-start sm:items-end gap-2 flex-shrink-0">
                {demand.status === 'in_lawyer_review' && canReview && (
                  <div className="flex items-center gap-2 bg-purple-500/10 border border-purple-500/20 rounded-lg px-4 py-2 text-purple-300 text-sm">
                    <AlertTriangle className="h-4 w-4" />
                    Aguarda a sua revisão
                  </div>
                )}
                <FinalDownloadButton demandId={demand.id} enabled={finalReady} />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Topo: briefing (2/3) + timeline/informações (1/3). Briefing com scroll interno no desktop para alinhar com a coluna lateral. */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Briefing — scroll interno no desktop; mobile mantém scroll natural da página.
              Truque: no desktop, briefing vira absolute dentro do wrapper pra NÃO contribuir
              com a altura do row do grid. Assim a lateral (Timeline+Informações) é quem define
              a altura, e o briefing estica pra essa altura via h-full. */}
          <div className="lg:col-span-2 lg:relative">
            <Card className="border-0 lg:absolute lg:inset-0 lg:flex lg:flex-col" style={{ backgroundColor: '#112240' }}>
              <CardHeader className="lg:flex-shrink-0">
                <CardTitle className="text-white text-base">Briefing</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 lg:flex-1 lg:overflow-y-auto lg:min-h-0 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-white/10 [&::-webkit-scrollbar-thumb]:rounded-full">
                {demand.objective && (
                  <div>
                    <p className="text-gray-500 text-xs uppercase tracking-wide mb-1">Objetivo</p>
                    <p className="text-gray-300 text-sm leading-relaxed">{demand.objective}</p>
                  </div>
                )}
                {demand.facts && (
                  <div className="pt-3 border-t border-white/5">
                    <p className="text-gray-500 text-xs uppercase tracking-wide mb-1">Fatos e Contexto</p>
                    <p className="text-gray-300 text-sm leading-relaxed whitespace-pre-wrap">{demand.facts}</p>
                  </div>
                )}
                {demand.strategic_notes && (
                  <div className="pt-3 border-t border-white/5">
                    <p className="text-gray-500 text-xs uppercase tracking-wide mb-1">Notas Estratégicas</p>
                    <p className="text-gray-300 text-sm leading-relaxed">{demand.strategic_notes}</p>
                  </div>
                )}
                {demand.adjustment_notes && (
                  <div className="pt-3 border-t border-white/5">
                    <div className="flex items-start gap-2 bg-red-500/10 rounded-lg p-3">
                      <AlertTriangle className="h-4 w-4 text-red-400 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-red-300 text-xs font-medium uppercase tracking-wide mb-1">Notas de Ajuste</p>
                        <p className="text-red-200/80 text-sm">{demand.adjustment_notes}</p>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Sidebar - Status timeline */}
          <div className="space-y-6">
            <Card className="border-0" style={{ backgroundColor: '#112240' }}>
              <CardHeader>
                <CardTitle className="text-white text-base">Timeline</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-0">
                  {statusOrder.map((s, idx) => {
                    const isDone = idx <= currentStatusIdx
                    const isCurrent = idx === currentStatusIdx
                    const historyEntry = statusHistory?.find(h => h.new_status === s)

                    return (
                      <div key={s} className="flex items-start gap-3">
                        <div className="flex flex-col items-center">
                          <div
                            className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
                            style={{
                              backgroundColor: isCurrent ? '#d4af37' : isDone ? '#d4af3730' : '#1e3a5f',
                              border: isCurrent ? '2px solid #d4af37' : isDone ? '2px solid #d4af3760' : '2px solid #1e3a5f',
                            }}
                          >
                            {isDone && !isCurrent && <CheckCircle className="h-4 w-4" style={{ color: '#d4af37' }} />}
                            {isCurrent && <div className="w-2.5 h-2.5 rounded-full bg-[#0a192f]" />}
                          </div>
                          {idx < statusOrder.length - 1 && (
                            <div
                              className="w-0.5 h-8 mt-0.5"
                              style={{ backgroundColor: isDone && idx < currentStatusIdx ? '#d4af3740' : '#1e3a5f' }}
                            />
                          )}
                        </div>
                        <div className="pb-2 pt-1 min-w-0 flex-1">
                          <p
                            className="text-sm font-medium"
                            style={{ color: isCurrent ? '#d4af37' : isDone ? '#e2e8f0' : '#4a6f9a' }}
                          >
                            {STATUS_LABELS[s]}
                          </p>
                          {historyEntry && (
                            <p className="text-gray-600 text-xs mt-0.5">
                              {formatDate(historyEntry.created_at)}
                            </p>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>

            {/* Meta info */}
            <Card className="border-0" style={{ backgroundColor: '#112240' }}>
              <CardHeader>
                <CardTitle className="text-white text-base">Informações</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">Criado em</span>
                  <span className="text-gray-300 text-right">
                    {demand.created_at ? new Date(demand.created_at).toLocaleDateString('pt-BR') : '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">ID</span>
                  <span className="text-gray-400 font-mono text-xs">#{params.id.slice(0, 8)}</span>
                </div>
                {demand.due_at && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Prazo</span>
                    <span className="text-gray-300">{new Date(demand.due_at).toLocaleDateString('pt-BR')}</span>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Abaixo do topo: tudo full width para dar espaço à peça renderizada */}
        <div className="mt-6 space-y-6">
          {/* Prévia do rascunho + histórico de versões (assistente e revisor veem o mesmo conteúdo) */}
          {canOperate && <DraftPreview versions={versions} />}
          {canOperate && <GapSidePanel gaps={gaps} demandId={demand.id} />}

          {/* v2: painel do Assistente (supervisão) e do Revisor (revisão + Checkpoint de Assinatura) */}
          <OperatorPanel demandId={demand.id} status={demand.status as DemandStatus} canOperate={canOperate} isReviewer={canReview} />
          <ReviewerPanel demandId={demand.id} status={demand.status as DemandStatus} canReview={canReview} versionNo={latestVersionNo} />

          {/* Comments */}
          <CommentSection
            demandId={demand.id}
            userId={user.id}
            initialComments={comments || []}
          />
        </div>
      </div>
    </>
  )
}
