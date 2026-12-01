import type { SupabaseClient } from '@supabase/supabase-js'
import type { ClaudeUsage } from '@/lib/ai/claude'
import { CONSUMO_ACTIONS, type UsageEvent, type ConsumoAction } from './types'

interface FetchParams {
  from: Date
  to: Date
  orgId?: string
}

const ZERO_USAGE: ClaudeUsage = {
  input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0,
}

function normalizeUsage(raw: unknown): ClaudeUsage {
  const u = (raw ?? {}) as Record<string, unknown>
  const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  return {
    input_tokens: n(u.input_tokens),
    output_tokens: n(u.output_tokens),
    cache_creation_input_tokens: n(u.cache_creation_input_tokens),
    cache_read_input_tokens: n(u.cache_read_input_tokens),
  }
}

// Lê os audit_logs das ações de IA no range e normaliza o jsonb new_data.
// Rows anteriores ao commit efcf054 (01/12/2026) chegam sem `usage` — viram zero
// em vez de undefined, pra agregações puras não terem que se preocupar.
export async function fetchUsageEvents(
  db: SupabaseClient,
  params: FetchParams,
): Promise<UsageEvent[]> {
  let q = db.from('audit_logs')
    .select('id, organization_id, user_id, action, entity_id, created_at, new_data')
    .in('action', CONSUMO_ACTIONS as unknown as string[])
    .gte('created_at', params.from.toISOString())
    .lt('created_at', params.to.toISOString())
  if (params.orgId) q = q.eq('organization_id', params.orgId)

  const { data, error } = await q
  if (error) throw new Error('fetchUsageEvents: ' + error.message)

  return (data ?? []).map((r: Record<string, unknown>) => {
    const newData = (r.new_data ?? {}) as Record<string, unknown>
    return {
      id: String(r.id),
      organization_id: r.organization_id ? String(r.organization_id) : null,
      user_id: r.user_id ? String(r.user_id) : null,
      action: r.action as ConsumoAction,
      entity_id: r.entity_id ? String(r.entity_id) : null,
      created_at: String(r.created_at),
      model: typeof newData.model === 'string' && newData.model.length > 0 ? newData.model : 'claude-sonnet-5',
      usage: newData.usage ? normalizeUsage(newData.usage) : { ...ZERO_USAGE },
      demand_id: typeof newData.demand_id === 'string' ? newData.demand_id : null,
      cost_cents: typeof newData.cost_cents === 'number' ? newData.cost_cents : null,
    }
  })
}
