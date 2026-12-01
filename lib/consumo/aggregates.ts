import { costFromUsage, USD_BRL } from '@/lib/ai/pricing'
import type { ClaudeUsage } from '@/lib/ai/claude'
import type { UsageEvent, ConsumoAction } from './types'

// Agregações puras sobre UsageEvent[]. Nenhuma faz IO. Decisões-chave:
// - "peças geradas" = ai_generate_draft + ai_apply_adjustment; read-process NÃO conta
//   como peça (é extração de texto), mas conta em custo.
// - dailySeries e monthlySeries bucketizam em America/Sao_Paulo (não UTC) pra bater
//   com a RPC org_demand_usage e com a tela de planos.
// - `display` em byUser segue a tabela da Review Focus do plano: trainer → "Jurista
//   Treinador", staff → "Equipe PennaJus", null → "—".

const TZ = 'America/Sao_Paulo'
const PECA_ACTIONS: ConsumoAction[] = ['ai_generate_draft', 'ai_apply_adjustment']

function sumUsage(a: ClaudeUsage, b: ClaudeUsage): ClaudeUsage {
  return {
    input_tokens: a.input_tokens + b.input_tokens,
    output_tokens: a.output_tokens + b.output_tokens,
    cache_creation_input_tokens: a.cache_creation_input_tokens + b.cache_creation_input_tokens,
    cache_read_input_tokens: a.cache_read_input_tokens + b.cache_read_input_tokens,
  }
}

const zeroUsage = (): ClaudeUsage => ({
  input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0,
})

function brlCentsOf(usage: ClaudeUsage, model: string): number {
  return costFromUsage(usage, model).brlCents
}

export interface KpiBlock {
  totalUsdCents: number
  totalBrlCents: number
  totalInputTokens: number
  totalOutputTokens: number
  pecasGeradas: number
  averageBrlCentsPerPeca: number
}

export function toKpis(events: UsageEvent[]): KpiBlock {
  let usdCents = 0
  let brlCents = 0
  let inputTokens = 0
  let outputTokens = 0
  let pecasGeradas = 0
  for (const e of events) {
    const c = costFromUsage(e.usage, e.model)
    usdCents += c.usdCents
    brlCents += c.brlCents
    inputTokens += e.usage.input_tokens + e.usage.cache_creation_input_tokens + e.usage.cache_read_input_tokens
    outputTokens += e.usage.output_tokens
    if (PECA_ACTIONS.includes(e.action)) pecasGeradas++
  }
  return {
    totalUsdCents: usdCents,
    totalBrlCents: brlCents,
    totalInputTokens: inputTokens,
    totalOutputTokens: outputTokens,
    pecasGeradas,
    averageBrlCentsPerPeca: pecasGeradas > 0 ? Math.round(brlCents / pecasGeradas) : 0,
  }
}

export interface OrgBreakdownRow {
  organization_id: string
  displayName: string
  brlCents: number
  tokens: number
  pecas: number
  percentOfTotal: number
}

export function byOrganization(events: UsageEvent[], orgNames: Map<string, string>): OrgBreakdownRow[] {
  const bucket = new Map<string, { brlCents: number; tokens: number; pecas: number }>()
  let total = 0
  for (const e of events) {
    if (!e.organization_id) continue
    const b = bucket.get(e.organization_id) ?? { brlCents: 0, tokens: 0, pecas: 0 }
    const c = costFromUsage(e.usage, e.model)
    b.brlCents += c.brlCents
    b.tokens += e.usage.input_tokens + e.usage.output_tokens + e.usage.cache_creation_input_tokens + e.usage.cache_read_input_tokens
    if (PECA_ACTIONS.includes(e.action)) b.pecas++
    bucket.set(e.organization_id, b)
    total += c.brlCents
  }
  const rows: OrgBreakdownRow[] = []
  for (const [organization_id, b] of bucket) {
    rows.push({
      organization_id,
      displayName: orgNames.get(organization_id) ?? 'Sem nome',
      brlCents: b.brlCents,
      tokens: b.tokens,
      pecas: b.pecas,
      percentOfTotal: total > 0 ? Math.round((b.brlCents / total) * 100) : 0,
    })
  }
  return rows.sort((a, b) => b.brlCents - a.brlCents)
}

export interface ModelBreakdownRow {
  model: string
  inputTokens: number
  outputTokens: number
  brlCents: number
}

export function byModel(events: UsageEvent[]): ModelBreakdownRow[] {
  const bucket = new Map<string, { usage: ClaudeUsage; brlCents: number }>()
  for (const e of events) {
    const b = bucket.get(e.model) ?? { usage: zeroUsage(), brlCents: 0 }
    b.usage = sumUsage(b.usage, e.usage)
    b.brlCents += brlCentsOf(e.usage, e.model)
    bucket.set(e.model, b)
  }
  return Array.from(bucket, ([model, b]) => ({
    model,
    inputTokens: b.usage.input_tokens + b.usage.cache_creation_input_tokens + b.usage.cache_read_input_tokens,
    outputTokens: b.usage.output_tokens,
    brlCents: b.brlCents,
  })).sort((a, b) => b.brlCents - a.brlCents)
}

export interface OperationBreakdownRow {
  action: ConsumoAction
  count: number
  brlCents: number
  percentOfTotal: number
}

const OP_ORDER: ConsumoAction[] = ['ai_generate_draft', 'ai_apply_adjustment', 'ai_read_process']

export function byOperation(events: UsageEvent[]): OperationBreakdownRow[] {
  const bucket = new Map<ConsumoAction, { count: number; brlCents: number }>()
  for (const op of OP_ORDER) bucket.set(op, { count: 0, brlCents: 0 })
  let total = 0
  for (const e of events) {
    const b = bucket.get(e.action)!
    b.count++
    b.brlCents += brlCentsOf(e.usage, e.model)
    total++
  }
  return OP_ORDER.map((action) => {
    const b = bucket.get(action)!
    return {
      action,
      count: b.count,
      brlCents: b.brlCents,
      percentOfTotal: total > 0 ? Math.round((b.count / total) * 100) : 0,
    }
  })
}

export interface UserBreakdownRow {
  userId: string | null
  display: string
  count: number
  lastActivity: Date | null
}

export function byUser(
  events: UsageEvent[],
  lookup: Map<string, { name: string; role: string | null }>,
): UserBreakdownRow[] {
  const bucket = new Map<string, { count: number; lastActivity: Date; display: string }>()
  // Chave especial pra user_id null: "null" como string.
  const NULL_KEY = '__null__'
  for (const e of events) {
    const key = e.user_id ?? NULL_KEY
    const b = bucket.get(key) ?? { count: 0, lastActivity: new Date(0), display: '' }
    b.count++
    const t = new Date(e.created_at)
    if (t > b.lastActivity) b.lastActivity = t
    if (!b.display) {
      if (e.user_id === null) b.display = '—'
      else {
        const info = lookup.get(e.user_id)
        if (!info) b.display = '—'
        else if (info.role === 'jurista_treinador') b.display = 'Jurista Treinador'
        else if (info.role === 'admin' || info.role === 'operador') b.display = 'Equipe PennaJus'
        else b.display = info.name
      }
    }
    bucket.set(key, b)
  }
  return Array.from(bucket, ([key, b]) => ({
    userId: key === NULL_KEY ? null : key,
    display: b.display,
    count: b.count,
    lastActivity: b.lastActivity.getTime() > 0 ? b.lastActivity : null,
  })).sort((a, b) => b.count - a.count)
}

// Extrai 'YYYY-MM-DD' local em America/Sao_Paulo (ISO-like, sortable).
function dayInSP(iso: string): string {
  const d = new Date(iso)
  // en-CA gera YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d)
}

function monthInSP(iso: string): string {
  const day = dayInSP(iso)
  return day.slice(0, 7) // YYYY-MM
}

// Enumera dias (YYYY-MM-DD) entre from e to, inclusive de ambos, em SP.
function enumerateDaysSP(from: Date, to: Date): string[] {
  const fromDay = dayInSP(from.toISOString())
  const toDay = dayInSP(to.toISOString())
  const out: string[] = []
  // Caminha dia a dia (UTC + 12h evita cair em DST, se houver).
  const start = new Date(fromDay + 'T12:00:00Z')
  const end = new Date(toDay + 'T12:00:00Z')
  for (let t = start.getTime(); t <= end.getTime(); t += 24 * 3600 * 1000) {
    out.push(dayInSP(new Date(t).toISOString()))
  }
  return Array.from(new Set(out)).sort()
}

export interface DailyPoint { day: string; brlCents: number; count: number }

export function dailySeries(events: UsageEvent[], from: Date, to: Date): DailyPoint[] {
  const bucket = new Map<string, { brlCents: number; count: number }>()
  for (const day of enumerateDaysSP(from, to)) bucket.set(day, { brlCents: 0, count: 0 })
  for (const e of events) {
    const day = dayInSP(e.created_at)
    if (!bucket.has(day)) bucket.set(day, { brlCents: 0, count: 0 })
    const b = bucket.get(day)!
    b.brlCents += brlCentsOf(e.usage, e.model)
    b.count++
  }
  return Array.from(bucket, ([day, b]) => ({ day, ...b })).sort((a, b) => (a.day < b.day ? -1 : 1))
}

export interface MonthlyPoint { month: string; count: number; brlCents: number }

// `monthlySeries` olha pra trás `monthsBack` meses a partir de `anchor` (inclusive
// o mês do anchor). Usa 'YYYY-MM' em SP.
export function monthlySeries(events: UsageEvent[], anchor: Date, monthsBack: number): MonthlyPoint[] {
  const months: string[] = []
  const anchorMonth = monthInSP(anchor.toISOString())
  const [yStr, mStr] = anchorMonth.split('-')
  let y = parseInt(yStr, 10)
  let m = parseInt(mStr, 10)
  for (let i = 0; i < monthsBack; i++) {
    months.unshift(`${y.toString().padStart(4, '0')}-${m.toString().padStart(2, '0')}`)
    m--
    if (m === 0) { m = 12; y-- }
  }
  const bucket = new Map<string, { count: number; brlCents: number }>()
  for (const month of months) bucket.set(month, { count: 0, brlCents: 0 })
  for (const e of events) {
    const month = monthInSP(e.created_at)
    if (!bucket.has(month)) continue
    const b = bucket.get(month)!
    b.count++
    b.brlCents += brlCentsOf(e.usage, e.model)
  }
  return months.map((month) => ({ month, ...bucket.get(month)! }))
}

// Export de conveniência pra consumidores que querem a constante junto.
export { USD_BRL }
