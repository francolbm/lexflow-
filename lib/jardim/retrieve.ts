import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@supabase/supabase-js'
import { embed } from './embed'

export interface RetrievedChunk {
  codigo: string
  numero: string
  texto: string
  materia: string[]
  urn: string
  fonte_url: string | null
  score: number
}

export interface RetrieveOptions {
  topK?: number
  codigosFilter?: string[]
  supabase?: SupabaseClient
  timeoutMs?: number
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

// Busca semântica de chunks legislativos. Falhas (embed ou RPC) são engolidas
// e viram [] — o chamador decide o fallback.
export async function retrieveLegislacao(
  query: string,
  options: RetrieveOptions = {},
): Promise<RetrievedChunk[]> {
  if (query.trim() === '') return []

  const embedImpl = options.embedImpl ?? embed
  const topK = options.topK ?? 5
  const codigosFilter = options.codigosFilter ?? []

  let queryEmbedding: string
  try {
    const e = await embedImpl(query)
    queryEmbedding = JSON.stringify(e.embedding)
  } catch {
    return []
  }

  const supabase = options.supabase ?? getDefaultClient()
  const { data, error } = await supabase.rpc('match_knowledge_chunks', {
    query_embedding: queryEmbedding,
    match_count: topK,
    codigos_filter: codigosFilter,
  })
  if (error || !data) return []
  return data as RetrievedChunk[]
}
