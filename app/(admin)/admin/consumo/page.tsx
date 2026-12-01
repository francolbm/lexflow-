import { redirect } from 'next/navigation'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { Card, CardContent } from '@/components/ui/card'
import { Activity, DollarSign, Cpu, FileText, Scale } from 'lucide-react'
import { fetchUsageEvents } from '@/lib/consumo/queries'
import { toKpis, byOrganization, byModel, byOperation, dailySeries } from '@/lib/consumo/aggregates'
import { VerticalBars } from '@/components/consumo/VerticalBars'
import { HorizontalBars } from '@/components/consumo/HorizontalBars'

// Painel A — Equipe PennaJus. Mostra R$ real, tokens, breakdown técnico.
// Guard restritivo igual /admin/metricas e /admin/planos: trainer NÃO acessa.
// Agregação em runtime sobre audit_logs (volume baixo esperado; migrar pra MV
// quando crescer, backlog Task #25 bl1).

const OPERATION_LABELS: Record<string, string> = {
  ai_generate_draft: 'Gerar rascunho',
  ai_apply_adjustment: 'Aplicar ajuste',
  ai_read_process: 'Ler processo',
}

interface Props {
  searchParams: { periodo?: string }
}

// Retorna o início e fim (exclusivo) do período em UTC, dado o nome ('mes-atual'
// ou 'mes-passado'). Mês "atual" = virada do mês em America/Sao_Paulo.
function rangeFor(periodo: string): { from: Date; to: Date; label: string } {
  const now = new Date()
  // Pega o 'YYYY-MM' atual em SP e constrói limites a partir dele.
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
  const todaySP = fmt.format(now) // YYYY-MM-DD local
  const [y, m] = todaySP.split('-').map((s) => parseInt(s, 10))
  // Primeiro dia do mês em SP (equivalente a day 1 em local), convertido pra UTC
  // "próximo do início" usando offset -03:00 fixo (SP não observa DST desde 2019).
  const monthStartSP = (yy: number, mm: number): Date => new Date(`${yy.toString().padStart(4, '0')}-${mm.toString().padStart(2, '0')}-01T00:00:00-03:00`)
  if (periodo === 'mes-passado') {
    const prevY = m === 1 ? y - 1 : y
    const prevM = m === 1 ? 12 : m - 1
    return { from: monthStartSP(prevY, prevM), to: monthStartSP(y, m), label: 'Mês passado' }
  }
  // default = mes-atual
  const nextY = m === 12 ? y + 1 : y
  const nextM = m === 12 ? 1 : m + 1
  return { from: monthStartSP(y, m), to: monthStartSP(nextY, nextM), label: 'Este mês' }
}

function fmtBRL(cents: number): string {
  return 'R$ ' + (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function fmtNumber(n: number): string {
  return n.toLocaleString('pt-BR')
}

export default async function ConsumoPage({ searchParams }: Props) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile || (profile.role !== 'operador' && profile.role !== 'admin')) {
    redirect(profile?.role === 'jurista_treinador' ? '/admin' : '/dashboard')
  }

  const periodo = searchParams.periodo === 'mes-passado' ? 'mes-passado' : 'mes-atual'
  const { from, to, label } = rangeFor(periodo)

  const service = createServiceClient()
  const [events, orgRows] = await Promise.all([
    fetchUsageEvents(service, { from, to }),
    service.from('organizations').select('id, name'),
  ])

  const orgNames = new Map<string, string>((orgRows.data ?? []).map((o: any) => [o.id, o.name]))

  const k = toKpis(events)
  const orgs = byOrganization(events, orgNames)
  const models = byModel(events)
  const ops = byOperation(events)
  const daily = dailySeries(events, from, to)

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-8" style={{ minHeight: '100vh', backgroundColor: '#060f1e' }}>
      <div className="mb-8 flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Consumo de Agentes IA</h1>
          <p className="text-gray-400 mt-1">Equipe PennaJus · {label} · dados a partir de 01/12/2026</p>
        </div>
        <div className="flex gap-2">
          <a
            href="?periodo=mes-atual"
            className={`text-xs px-3 py-1.5 rounded-lg ${periodo === 'mes-atual' ? 'text-black' : 'text-gray-400 hover:text-white'}`}
            style={periodo === 'mes-atual' ? { backgroundColor: '#d4af37' } : { backgroundColor: '#0d1f38' }}
          >
            Este mês
          </a>
          <a
            href="?periodo=mes-passado"
            className={`text-xs px-3 py-1.5 rounded-lg ${periodo === 'mes-passado' ? 'text-black' : 'text-gray-400 hover:text-white'}`}
            style={periodo === 'mes-passado' ? { backgroundColor: '#d4af37' } : { backgroundColor: '#0d1f38' }}
          >
            Mês passado
          </a>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { label: 'Custo (R$)', value: fmtBRL(k.totalBrlCents), icon: DollarSign, color: '#d4af37' },
          { label: 'Tokens (in + out)', value: fmtNumber(k.totalInputTokens + k.totalOutputTokens), icon: Cpu, color: '#3b82f6' },
          { label: 'Peças geradas', value: fmtNumber(k.pecasGeradas), icon: FileText, color: '#10b981' },
          { label: 'Custo médio / peça', value: fmtBRL(k.averageBrlCentsPerPeca), icon: Scale, color: '#a855f7' },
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

      {/* Consumo diário */}
      <Card className="border-0 mb-6" style={{ backgroundColor: '#0d1f38' }}>
        <CardContent className="pt-6">
          <h3 className="text-white font-semibold mb-5 flex items-center gap-2">
            <Activity className="h-4 w-4" style={{ color: '#d4af37' }} />
            Consumo diário (R$)
          </h3>
          <VerticalBars
            data={daily.map((d) => ({ label: d.day, value: d.brlCents }))}
            valueLabel={(v) => fmtBRL(v)}
          />
        </CardContent>
      </Card>

      {/* Grid: Breakdown por org | Modelo + Operação */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-0" style={{ backgroundColor: '#0d1f38' }}>
          <CardContent className="pt-6">
            <h3 className="text-white font-semibold mb-5">Por escritório (custo R$)</h3>
            <HorizontalBars
              rows={orgs.map((o) => ({
                label: o.organization_id,
                display: o.displayName,
                value: o.brlCents,
                percent: o.percentOfTotal,
                valueText: fmtBRL(o.brlCents),
              }))}
            />
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="border-0" style={{ backgroundColor: '#0d1f38' }}>
            <CardContent className="pt-6">
              <h3 className="text-white font-semibold mb-5">Por modelo</h3>
              <HorizontalBars
                rows={(() => {
                  const totalBrl = models.reduce((s, m) => s + m.brlCents, 0)
                  return models.map((m) => ({
                    label: m.model,
                    display: m.model,
                    value: m.brlCents,
                    percent: totalBrl > 0 ? Math.round((m.brlCents / totalBrl) * 100) : 0,
                    valueText: fmtBRL(m.brlCents),
                  }))
                })()}
              />
            </CardContent>
          </Card>

          <Card className="border-0" style={{ backgroundColor: '#0d1f38' }}>
            <CardContent className="pt-6">
              <h3 className="text-white font-semibold mb-5">Por operação</h3>
              <HorizontalBars
                rows={ops.map((o) => ({
                  label: o.action,
                  display: OPERATION_LABELS[o.action] ?? o.action,
                  value: o.count,
                  percent: o.percentOfTotal,
                  valueText: `${o.count} (${fmtBRL(o.brlCents)})`,
                }))}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
