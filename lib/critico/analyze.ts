import type { RetrievedChunk } from '../jardim/retrieve'
import type { Trecho } from './segment'

export interface AnalyzeInput {
  trechos: Trecho[]
  chunksRetrieved: RetrievedChunk[]
  retrievalScores: Map<string, number>
  lowRetrievalThreshold?: number
}

export interface GapDetection {
  trechoId: string
  trecho: string
  reason: 'low_retrieval' | 'no_anchor' | 'high_uncertainty'
  retrievalScores: Record<string, number>
  confidence: number
}

const LIMIAR_PADRAO = 0.55
const CONFIANCA_NO_ANCHOR = 0.3

// Referências a artigos citados no trecho (ex.: "art. 239", "artigo 5-A").
const REGEX_ARTIGO = /\bart(?:\.?|igo)\s*(\d+(?:-[A-Z])?)/g

// Detecta lacunas no nível do trecho. Sem chunks recuperados, devolve [] (degrada
// sem marcar a peça inteira como lacuna). 'high_uncertainty' é reservado e não é
// produzido nesta task.
export function analisarPeca(input: AnalyzeInput): GapDetection[] {
  const { trechos, chunksRetrieved, retrievalScores } = input
  if (chunksRetrieved.length === 0) return []

  const limiar = input.lowRetrievalThreshold ?? LIMIAR_PADRAO
  const scoresRegistrados = Object.fromEntries(retrievalScores)
  const maxScore = Math.max(...chunksRetrieved.map(c => c.score))
  const numerosRecuperados = new Set(chunksRetrieved.map(c => c.numero))

  const gaps: GapDetection[] = []

  for (const trecho of trechos) {
    const artigosCitados = Array.from(trecho.texto.matchAll(REGEX_ARTIGO), m => m[1])
    const algumArtigoAncorado = artigosCitados.some(n => numerosRecuperados.has(n))

    if (artigosCitados.length > 0 && !algumArtigoAncorado) {
      gaps.push({
        trechoId: trecho.id,
        trecho: trecho.texto,
        reason: 'no_anchor',
        retrievalScores: scoresRegistrados,
        confidence: CONFIANCA_NO_ANCHOR,
      })
      continue
    }

    if (maxScore < limiar) {
      gaps.push({
        trechoId: trecho.id,
        trecho: trecho.texto,
        reason: 'low_retrieval',
        retrievalScores: scoresRegistrados,
        confidence: 1 - maxScore,
      })
    }
  }

  return gaps
}
