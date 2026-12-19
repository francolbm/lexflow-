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
  embedImpl?: typeof embed
  onError?: (stage: 'embed' | 'rpc' | 'client', err: unknown) => void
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

// Busca semântica de chunks legislativos. Qualquer falha (criação do client,
// embed ou RPC) é engolida e vira [] — o chamador decide o fallback. Se
// options.onError for passado, ele é chamado com o estágio antes do []
// para o chamador poder registrar (ex.: audit_logs).
export async function retrieveLegislacao(
  query: string,
  options: RetrieveOptions = {},
): Promise<RetrievedChunk[]> {
  if (query.trim() === '') return []

  const embedImpl = options.embedImpl ?? embed
  const topK = options.topK ?? 5
  const codigosFilter = options.codigosFilter ?? []

  let stage: 'embed' | 'rpc' | 'client' = 'client'
  let reported = false
  // onError é chamado no máximo uma vez por falha; se o callback do chamador
  // lançar, o erro é engolido para não quebrar o fallback silencioso.
  const notify = (s: 'embed' | 'rpc' | 'client', err: unknown) => {
    if (reported) return
    reported = true
    try {
      options.onError?.(s, err)
    } catch {
      // onError do chamador não pode quebrar o fallback silencioso
    }
  }
  try {
    stage = 'embed'
    const e = await embedImpl(query)
    const queryEmbedding = JSON.stringify(e.embedding)

    stage = 'client'
    const supabase = options.supabase ?? getDefaultClient()

    stage = 'rpc'
    const { data, error } = await supabase.rpc('match_knowledge_chunks', {
      query_embedding: queryEmbedding,
      match_count: topK,
      codigos_filter: codigosFilter,
    })
    if (error) {
      notify('rpc', error)
      return []
    }
    if (!Array.isArray(data)) {
      notify('rpc', new Error('data não-array retornado pela RPC'))
      return []
    }
    return data as RetrievedChunk[]
  } catch (err) {
    notify(stage, err)
    return []
  }
}
