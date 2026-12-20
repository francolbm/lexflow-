import { retrieveLegislacao, type RetrievedChunk } from './retrieve'
import { formatRetrievedForPrompt } from './format-for-prompt'
import { LAWS_FASE_0 } from './laws'

export interface MaybeRetrieveDeps {
  flag?: string
  retrieve?: (q: string, opts?: { codigosFilter?: string[], topK?: number }) => Promise<RetrievedChunk[]>
}

export interface JardimLookup {
  block: string
  chunks: RetrievedChunk[]
}

const EMPTY: JardimLookup = { block: '', chunks: [] }

export async function maybeRetrieveForProduce(parts: Array<string | null | undefined>, deps?: MaybeRetrieveDeps): Promise<JardimLookup> {
  const flag = deps?.flag ?? process.env.NEXT_PUBLIC_FEATURE_JARDIM_RAG
  if (flag !== 'true') return EMPTY
  try {
    const q = parts.filter((p): p is string => !!p && p.trim().length > 0).join('\n\n').trim()
    if (!q) return EMPTY
    const chunks = await (deps?.retrieve ?? retrieveLegislacao)(q, { codigosFilter: LAWS_FASE_0.map(l => l.codigo), topK: 5 })
    return { block: formatRetrievedForPrompt(chunks), chunks }
  } catch { return EMPTY }
}
