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
  error_stage?: 'embed' | 'rpc' | 'client' | 'helper'
  error_msg?: string
  query_len?: number
}

const EMPTY: JardimLookup = { block: '', chunks: [] }

export async function maybeRetrieveForProduce(parts: Array<string | null | undefined>, deps?: MaybeRetrieveDeps): Promise<JardimLookup> {
  const flag = deps?.flag ?? process.env.NEXT_PUBLIC_FEATURE_JARDIM_RAG
  if (flag !== 'true') return EMPTY
  const q = parts.filter((p): p is string => !!p && p.trim().length > 0).join('\n\n').trim()
  if (!q) return EMPTY
  let errorStage: 'embed' | 'rpc' | 'client' | undefined
  let errorMsg: string | undefined
  try {
    const call = deps?.retrieve ?? ((qq, opts) => retrieveLegislacao(qq, {
      ...opts,
      onError: (stage, err) => {
        errorStage = stage
        errorMsg = err instanceof Error ? err.message : String(err)
      },
    }))
    const chunks = await call(q, { codigosFilter: LAWS_FASE_0.map(l => l.codigo), topK: 5 })
    const base: JardimLookup = { block: formatRetrievedForPrompt(chunks), chunks, query_len: q.length }
    if (errorStage) return { ...base, error_stage: errorStage, error_msg: errorMsg }
    return base
  } catch (err) {
    return { block: '', chunks: [], error_stage: 'helper', error_msg: err instanceof Error ? err.message : String(err), query_len: q.length }
  }
}
