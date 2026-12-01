import type { ClaudeUsage } from '@/lib/ai/claude'

// Linha normalizada de audit_logs pronta pras agregações do painel de consumo.
// Fonte real: audit_logs.new_data.(usage|model|demand_id|cost_cents). Linhas
// anteriores a 01/12/2026 (antes do commit efcf054) chegam com usage zerado.
export interface UsageEvent {
  id: string
  organization_id: string | null
  user_id: string | null
  action: 'ai_generate_draft' | 'ai_apply_adjustment' | 'ai_read_process'
  entity_id: string | null
  created_at: string
  model: string
  usage: ClaudeUsage
  demand_id: string | null
  cost_cents: number | null
}

export const CONSUMO_ACTIONS = ['ai_generate_draft', 'ai_apply_adjustment', 'ai_read_process'] as const
export type ConsumoAction = typeof CONSUMO_ACTIONS[number]
