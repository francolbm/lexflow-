import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@supabase/supabase-js'
import { embed } from './embed'

export interface PrivateMatch {
  id: string
  input_text: string
  legal_area: string | null
  artigo_lei: string | null
  score: number
}

export interface RetrievePrivateOptions {
  topK?: number
  client?: Pick<SupabaseClient, 'rpc'>
  embedImpl?: typeof embed
}

let lazyClient: SupabaseClient | null = null

function getDefaultClient(): SupabaseClient {
  if (!lazyClient) {
    lazyClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    )
  }
  return lazyClient
}

// Busca as contribuições anteriores do próprio escritório (organization_id).
// Qualquer falha vira [] — a Via Privada nunca pode derrubar a produção da peça.
export async function retrievePrivate(
  query: string,
  organizationId: string,
  opts: RetrievePrivateOptions = {},
): Promise<PrivateMatch[]> {
  if (query.trim() === '' || !organizationId) return []
  try {
    const e = await (opts.embedImpl ?? embed)(query)
    const client = opts.client ?? getDefaultClient()
    const { data, error } = await client.rpc('match_gap_contributions', {
      query_embedding: JSON.stringify(e.embedding),
      target_org: organizationId,
      match_count: opts.topK ?? 5,
    })
    if (error || !Array.isArray(data)) return []
    return data as PrivateMatch[]
  } catch {
    return []
  }
}

export function formatPrivateForPrompt(matches: PrivateMatch[]): string {
  if (!matches.length) return ''
  const items = matches.map(m => {
    const tag = [m.legal_area, m.artigo_lei].filter(Boolean).join(' · ')
    return `[${m.id}${tag ? ` — ${tag}` : ''}]: ${m.input_text}`
  })
  return `FONTES DO SEU ESCRITÓRIO (do painel de treinamento)\n\nUse estes trechos autorais como insumo para calibrar a tese à prática do escritório. Não cite literalmente nem transcreva como se fossem jurisprudência: preserve a ideia central e reescreva no estilo da peça.\n\n${items.join('\n\n')}`
}

export interface MaybeRetrievePrivateDeps {
  flag?: string
  retrieve?: typeof retrievePrivate
}

export async function maybeRetrievePrivate(
  parts: Array<string | null | undefined>,
  organizationId: string,
  deps?: MaybeRetrievePrivateDeps,
): Promise<{ block: string; matches: PrivateMatch[] }> {
  const flag = deps?.flag ?? process.env.NEXT_PUBLIC_FEATURE_CANAL_LACUNAS
  if (flag !== 'true') return { block: '', matches: [] }
  const q = parts.filter((p): p is string => !!p && p.trim().length > 0).join('\n\n').trim()
  if (!q) return { block: '', matches: [] }
  try {
    const matches = await (deps?.retrieve ?? retrievePrivate)(q, organizationId, { topK: 5 })
    return { block: formatPrivateForPrompt(matches), matches }
  } catch {
    return { block: '', matches: [] }
  }
}
