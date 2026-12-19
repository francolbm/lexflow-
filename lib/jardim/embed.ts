// Embedding com circuit breaker Voyage → OpenAI.
//
// Voyage-3 (primária, 1024d) tem melhor qualidade em pt-BR técnico mas:
//   - free tier tem RPM apertado (3/min); pay-as-you-go sobe pra 2000/min
//   - como qualquer API externa, pode cair, estourar timeout ou retornar 5xx
//
// Por isso: toda vez que a Voyage falha (timeout, 429, 5xx, rede), caímos pra OpenAI
// text-embedding-3-small com dimensions=1024 (Matryoshka — bate dimensão da Voyage pra
// não quebrar comparação no pgvector). Se ambas falham, propagamos.
//
// Importante: a dimensão COINCIDENTE é condição de operar o RAG sem corrupção silenciosa.
// Chunks ingeridos com dim=1024 nunca devem ser comparados com embedding dim=1536.

export type EmbedProvider = 'voyage' | 'openai'

export interface EmbedResult {
  embedding: number[]
  provider: EmbedProvider
  ms: number
}

export interface EmbedOptions {
  voyageKey?: string
  openaiKey?: string
  voyageTimeoutMs?: number
  openaiTimeoutMs?: number
  fetchImpl?: typeof fetch
  onFallback?: (reason: string) => void
}

const VOYAGE_URL = 'https://api.voyageai.com/v1/embeddings'
const OPENAI_URL = 'https://api.openai.com/v1/embeddings'
const DEFAULT_VOYAGE_TIMEOUT = 3000
const DEFAULT_OPENAI_TIMEOUT = 5000
const EMBED_DIM = 1024

interface EmbedBody {
  data: Array<{ embedding: number[] }>
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timeout)
  }
}

async function callVoyage(
  text: string,
  key: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<number[]> {
  const res = await fetchWithTimeout(
    fetchImpl,
    VOYAGE_URL,
    {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: [text], model: 'voyage-3' }),
    },
    timeoutMs,
  )
  if (!res.ok) {
    throw new Error(`voyage HTTP ${res.status}`)
  }
  const body = (await res.json()) as EmbedBody
  const embedding = body.data?.[0]?.embedding
  if (!Array.isArray(embedding) || embedding.length !== EMBED_DIM) {
    throw new Error(`voyage resposta inválida: embedding faltando ou dim != ${EMBED_DIM}`)
  }
  return embedding
}

async function callOpenAI(
  text: string,
  key: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<number[]> {
  const res = await fetchWithTimeout(
    fetchImpl,
    OPENAI_URL,
    {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: text,
        model: 'text-embedding-3-small',
        dimensions: EMBED_DIM,
      }),
    },
    timeoutMs,
  )
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`openai HTTP ${res.status}: ${detail.slice(0, 160)}`)
  }
  const body = (await res.json()) as EmbedBody
  const embedding = body.data?.[0]?.embedding
  if (!Array.isArray(embedding) || embedding.length !== EMBED_DIM) {
    throw new Error(`openai resposta inválida: embedding faltando ou dim != ${EMBED_DIM}`)
  }
  return embedding
}

export async function embed(text: string, opts: EmbedOptions = {}): Promise<EmbedResult> {
  if (!text || !text.trim()) {
    throw new Error('embed: texto vazio ou só com espaços')
  }
  const voyageKey = opts.voyageKey ?? process.env.VOYAGE_API_KEY ?? ''
  const openaiKey = opts.openaiKey ?? process.env.OPENAI_API_KEY ?? ''
  if (!voyageKey && !openaiKey) {
    throw new Error('embed: nenhuma chave disponível (VOYAGE_API_KEY e OPENAI_API_KEY ausentes)')
  }
  const fetchImpl = opts.fetchImpl ?? fetch
  const voyageTimeout = opts.voyageTimeoutMs ?? DEFAULT_VOYAGE_TIMEOUT
  const openaiTimeout = opts.openaiTimeoutMs ?? DEFAULT_OPENAI_TIMEOUT

  if (voyageKey) {
    const start = Date.now()
    try {
      const embedding = await callVoyage(text, voyageKey, fetchImpl, voyageTimeout)
      return { embedding, provider: 'voyage', ms: Date.now() - start }
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'voyage desconhecido'
      opts.onFallback?.(reason)
      if (!openaiKey) throw err
    }
  }

  if (!openaiKey) {
    throw new Error('embed: Voyage falhou e nenhuma chave OpenAI de fallback configurada')
  }
  const start = Date.now()
  const embedding = await callOpenAI(text, openaiKey, fetchImpl, openaiTimeout)
  return { embedding, provider: 'openai', ms: Date.now() - start }
}
