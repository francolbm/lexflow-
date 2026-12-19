import { retrieveLegislacao, type RetrievedChunk } from './retrieve'
import { formatRetrievedForPrompt } from './format-for-prompt'
import { LAWS_FASE_0 } from './laws'

export interface MaybeRetrieveDeps {
  flag?: string
  retrieve?: (q: string, opts?: { codigosFilter?: string[], topK?: number }) => Promise<RetrievedChunk[]>
}

export async function maybeRetrieveForProduce(briefing: string, strategicNotes: string | null, deps?: MaybeRetrieveDeps): Promise<string> {
  const flag = deps?.flag ?? process.env.NEXT_PUBLIC_FEATURE_JARDIM_RAG
  if (flag !== 'true') return ''
  try {
    const q = `${briefing ?? ''}\n\n${strategicNotes ?? ''}`.trim()
    if (!q) return ''
    const chunks = await (deps?.retrieve ?? retrieveLegislacao)(q, { codigosFilter: LAWS_FASE_0.map(l => l.codigo), topK: 5 })
    return formatRetrievedForPrompt(chunks)
  } catch { return '' }
}
