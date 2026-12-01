import type { ClaudeUsage } from '@/lib/ai/claude'

// Pricing e conversão. `USD_BRL` é constante — atualiza manualmente quando a taxa
// variar significativamente. Backlog (Task #25 bl1): integração com API de câmbio.
// Modelo desconhecido cai em claude-sonnet-5 pra não travar painel se a Anthropic
// publicar uma versão nova antes da gente atualizar a tabela.

export const AI_PRICING_USD_PER_MILLION: Record<string, { input: number; output: number }> = {
  'claude-sonnet-5': { input: 3.0, output: 15.0 },
}

export const USD_BRL = 5.5

const FALLBACK_MODEL = 'claude-sonnet-5'

function resolveModel(model: string): string {
  if (AI_PRICING_USD_PER_MILLION[model]) return model
  // Match por prefixo (ex.: 'claude-sonnet-5-20261101' → 'claude-sonnet-5').
  for (const known of Object.keys(AI_PRICING_USD_PER_MILLION)) {
    if (model.startsWith(known)) return known
  }
  return FALLBACK_MODEL
}

export interface CostResult {
  usdCents: number
  brlCents: number
  modelMatched: string
}

export function costFromUsage(usage: ClaudeUsage, model: string): CostResult {
  const matched = resolveModel(model)
  const price = AI_PRICING_USD_PER_MILLION[matched]
  const inputTokens = usage.input_tokens + usage.cache_creation_input_tokens + usage.cache_read_input_tokens
  const outputTokens = usage.output_tokens
  const usd = (inputTokens * price.input + outputTokens * price.output) / 1_000_000
  const usdCents = Math.round(usd * 100)
  const brlCents = Math.round(usdCents * USD_BRL)
  return { usdCents, brlCents, modelMatched: matched }
}
