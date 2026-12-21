import { analisarPeca, type AnalyzeInput, type GapDetection } from '../critico/analyze'
import { segmentarPeca } from '../critico/segment'
import type { RetrievedChunk } from '../jardim/retrieve'

export interface TrainerGapRow {
  demand_id: string
  organization_id: string
  trecho_recusado: string
  reason: GapDetection['reason']
  retrieval_scores: Record<string, number>
  advogado_action: 'pending'
  status: 'open'
}

export interface MaybeRunCriticoArgs {
  texto: string
  chunksRetrieved: RetrievedChunk[]
  retrievalScores: Map<string, number>
  demandId: string
  organizationId: string
  flag?: string
  deps?: {
    analisar?: (input: AnalyzeInput) => GapDetection[]
    insertGaps?: (rows: TrainerGapRow[]) => Promise<void>
  }
}

export interface CriticoResult {
  gapsSaved: number
  flagOn: boolean
  error?: string
}

async function defaultInsertGaps(rows: TrainerGapRow[]): Promise<void> {
  const { createServiceClient } = await import('@/lib/supabase/server')
  const { error } = await createServiceClient().from('trainer_gaps').insert(rows)
  if (error) throw new Error(error.message)
}

/** Chave do mapa de scores: `${codigo}:${numero}` (RetrievedChunk não tem id). */
export function buildRetrievalScores(chunks: RetrievedChunk[]): Map<string, number> {
  return new Map(chunks.map(c => [`${c.codigo}:${c.numero}`, c.score]))
}

export async function maybeRunCritico(args: MaybeRunCriticoArgs): Promise<CriticoResult> {
  const flag = args.flag ?? process.env.NEXT_PUBLIC_FEATURE_CANAL_LACUNAS
  if (flag !== 'true') return { gapsSaved: 0, flagOn: false }
  try {
    const analisar = args.deps?.analisar ?? analisarPeca
    const insertGaps = args.deps?.insertGaps ?? defaultInsertGaps
    const detections = analisar({
      trechos: segmentarPeca(args.texto),
      chunksRetrieved: args.chunksRetrieved,
      retrievalScores: args.retrievalScores,
    })
    if (detections.length === 0) return { gapsSaved: 0, flagOn: true }
    const rows: TrainerGapRow[] = detections.map(d => ({
      demand_id: args.demandId,
      organization_id: args.organizationId,
      trecho_recusado: d.trecho,
      reason: d.reason,
      retrieval_scores: d.retrievalScores,
      advogado_action: 'pending',
      status: 'open',
    }))
    await insertGaps(rows)
    return { gapsSaved: rows.length, flagOn: true }
  } catch (e) {
    return { gapsSaved: 0, flagOn: true, error: e instanceof Error ? e.message : String(e) }
  }
}
