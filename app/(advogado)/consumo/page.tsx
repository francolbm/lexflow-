import { redirect } from 'next/navigation'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { Card, CardContent } from '@/components/ui/card'
import { Header } from '@/components/layout/Header'
import { Activity, FileText, AlertTriangle, Scale } from 'lucide-react'
import { fetchUsageEvents } from '@/lib/consumo/queries'
import { byUser, monthlySeries } from '@/lib/consumo/aggregates'
import { summarizeEscritorio } from '@/lib/consumo/escritorio'
import { getDemandUsage, getDemandUsageForMonth, fmtResetDate } from '@/lib/quota'
import { VerticalBars } from '@/components/consumo/VerticalBars'

// Painel B — admin/advogado do escritório. Fala "demandas", nunca R$/tokens/modelo.
// Guard do layout (advogado) já exclui staff pleno e trainer; aqui só checamos
// que o usuário tem uma org ativa.

interface Props {
  searchParams: { periodo?: string }
}

function rangeFor(periodo: string): { from: Date; to: Date; label: string } {
  const now = new Date()
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
  const [y, m] = fmt.format(now).split('-').map((s) => parseInt(s, 10))
  const monthStartSP = (yy: number, mm: number): Date =>
    new Date(`${yy.toString().padStart(4, '0')}-${mm.toString().padStart(2, '0')}-01T00:00:00-03:00`)
  if (periodo === 'mes-passado') {
    const prevY = m === 1 ? y - 1 : y
    const prevM = m === 1 ? 12 : m - 1
    return { from: monthStartSP(prevY, prevM), to: monthStartSP(y, m), label: 'Mês passado' }
  }
  const nextY = m === 12 ? y + 1 : y
  const nextM = m === 12 ? 1 : m + 1
  return { from: monthStartSP(y, m), to: monthStartSP(nextY, nextM), label: 'Este mês' }
}

function barColor(percent: number): string {
  if (percent >= 100) return '#ef4444'
  if (percent >= 90) return '#f59e0b'
  if (percent >= 70) return '#eab308'
  return '#10b981'
}

export default async function ConsumoEscritorioPage({ searchParams }: Props) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  const { data: membership } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', user.id)
    .eq('status', 'active')
    .single()
  const orgId = membership?.organization_id
  if (!orgId) redirect('/dashboard')

  const periodo = searchParams.periodo === 'mes-passado' ? 'mes-passado' : 'mes-atual'
  const { from, to, label } = rangeFor(periodo)

  // Pra "Mês passado" a barra vira retrovisor: contamos demandas criadas no mês
  // selecionado, não o ciclo corrente. Extraímos (y, m) em São Paulo a partir
  // de `from`, que é 00:00 do dia 1 do mês selecionado em America/Sao_Paulo.
  const fmtYM = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
  })
  const [yStr, mStr] = fmtYM.format(from).split('-')
  const year = parseInt(yStr, 10)
  const month = parseInt(mStr, 10)

  const service = createServiceClient()
  const [events, usage, profilesOfOrg] = await Promise.all([
    fetchUsageEvents(service, { from, to, orgId }),
    periodo === 'mes-passado'
      ? getDemandUsageForMonth(supabase, orgId, year, month)
      : getDemandUsage(supabase, orgId),
    service.from('profiles')
      .select('id, full_name, role')
      .in('id', (await service.from('organization_members').select('user_id').eq('organization_id', orgId)).data?.map((m: any) => m.user_id) ?? []),
  ])

  const summary = summarizeEscritorio(events)

  const userLookup = new Map<string, { name: string; role: string | null }>()
  for (const p of (profilesOfOrg.data ?? []) as any[]) {
    userLookup.set(p.id, { name: p.full_name ?? '—', role: p.role ?? null })
  }
  const userRows = byUser(events, userLookup)
  // Histórico de 6 meses do escritório (independe do filtro de período da página).
  const sixMonthsAgo = new Date()
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6)
  const eventsHistorical = await fetchUsageEvents(service, { from: sixMonthsAgo, to: new Date(), orgId })
  const monthly6 = monthlySeries(eventsHistorical, new Date(), 6)

  const quotaPercent = usage?.percent ?? 0
  const quotaColor = barColor(quotaPercent)

  // Rótulo da barra: "neste ciclo · renova em ..." pro mês atual; no retrovisor,
  // "em <Mês>/<AAAA> · ciclo encerrado em ...".
  const monthNameFmt = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    month: 'long',
  })
  const monthName = monthNameFmt.format(from).replace(/^./, (c) => c.toUpperCase())
  const quotaWhen = periodo === 'mes-passado'
    ? `em ${monthName}/${year}`
    : 'neste ciclo'
  const quotaResetLabel = periodo === 'mes-passado' ? 'ciclo encerrado em' : 'renova em'

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#060f1e' }}>
      <Header title="Seu consumo" profile={profile as any} />
      <div className="px-4 sm:px-6 lg:px-8 py-8 max-w-6xl mx-auto">
        <div className="mb-8 flex items-start justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-bold text-white">Seu consumo</h1>
            <p className="text-gray-400 mt-1">{label}</p>
          </div>
          <div className="flex gap-2">
            <a
              href="?periodo=mes-atual"
              className="text-xs px-3 py-1.5 rounded-lg"
              style={periodo === 'mes-atual' ? { backgroundColor: '#d4af37', color: '#000' } : { backgroundColor: '#0d1f38', color: '#9ca3af' }}
            >
              Este mês
            </a>
            <a
              href="?periodo=mes-passado"
              className="text-xs px-3 py-1.5 rounded-lg"
              style={periodo === 'mes-passado' ? { backgroundColor: '#d4af37', color: '#000' } : { backgroundColor: '#0d1f38', color: '#9ca3af' }}
            >
              Mês passado
            </a>
          </div>
        </div>

        {/* Barra do plano */}
        {usage && (
          <Card className="border-0 mb-6" style={{ backgroundColor: '#0d1f38' }}>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-white font-semibold">Plano do escritório</h3>
                  <p className="text-gray-400 text-sm mt-1">
                    {usage.used} de {usage.quota} demandas usadas {quotaWhen} · {quotaResetLabel} {fmtResetDate(usage.resetsAt)}
                  </p>
                </div>
                <span className="text-2xl font-bold" style={{ color: quotaColor }}>{quotaPercent}%</span>
              </div>
              <div className="h-3 rounded-full" style={{ backgroundColor: '#ffffff10' }}>
                <div
                  className="h-3 rounded-full transition-all"
                  style={{ width: `${Math.min(quotaPercent, 100)}%`, backgroundColor: quotaColor }}
                />
              </div>
            </CardContent>
          </Card>
        )}

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[
            { label: 'Demandas no mês', value: summary.demandasNoMes, icon: FileText, color: '#d4af37' },
            { label: 'Peças com ajuste', value: summary.pecasComAjuste, icon: AlertTriangle, color: '#f59e0b' },
            { label: '% com ajuste', value: `${summary.percentComAjuste}%`, icon: Activity, color: '#a855f7' },
            { label: 'Ajustes médios / peça', value: summary.ajustesMediosPorPeca.toLocaleString('pt-BR'), icon: Scale, color: '#3b82f6' },
          ].map(({ label, value, icon: Icon, color }) => (
            <Card key={label} className="border-0" style={{ backgroundColor: '#0d1f38' }}>
              <CardContent className="pt-5 pb-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-500 text-xs">{label}</p>
                    <p className="text-2xl font-bold text-white mt-1">{value}</p>
                  </div>
                  <div className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${color}20` }}>
                    <Icon className="h-5 w-5" style={{ color }} />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Por advogado/assistente */}
        <Card className="border-0 mb-6" style={{ backgroundColor: '#0d1f38' }}>
          <CardContent className="pt-6">
            <h3 className="text-white font-semibold mb-5">Por advogado / assistente</h3>
            {userRows.length === 0 ? (
              <p className="text-gray-500 text-sm">Nenhuma atividade no período</p>
            ) : (
              <div className="divide-y divide-white/5">
                {userRows.map((r) => (
                  <div key={r.userId ?? 'null'} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="text-white text-sm">{r.display}</p>
                      <p className="text-gray-500 text-xs mt-0.5">
                        Última atividade: {r.lastActivity ? r.lastActivity.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—'}
                      </p>
                    </div>
                    <span className="text-white font-medium">{r.count} {r.count === 1 ? 'peça' : 'peças'}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Histórico 6 meses */}
        <Card className="border-0" style={{ backgroundColor: '#0d1f38' }}>
          <CardContent className="pt-6">
            <h3 className="text-white font-semibold mb-5">Últimos 6 meses (demandas)</h3>
            <VerticalBars
              data={monthly6.map((m) => ({ label: m.month, value: m.count }))}
              valueLabel={(v) => `${v} ${v === 1 ? 'demanda' : 'demandas'}`}
              color="#d4af37"
            />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
