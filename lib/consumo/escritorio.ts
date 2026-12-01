import type { UsageEvent } from './types'

// Agregação específica do Painel B (escritório). Nunca expõe R$/tokens/modelo:
// o cliente só vê "demandas" (unidade de cobrança do plano).

export interface EscritorioSummary {
  demandasNoMes: number
  pecasComAjuste: number
  percentComAjuste: number
  ajustesMediosPorPeca: number
}

export function summarizeEscritorio(events: UsageEvent[]): EscritorioSummary {
  const demandIds = new Set<string>()
  const demandsWithAdjustment = new Set<string>()
  let totalAdjustments = 0
  for (const e of events) {
    if (!e.demand_id) continue
    demandIds.add(e.demand_id)
    if (e.action === 'ai_apply_adjustment') {
      demandsWithAdjustment.add(e.demand_id)
      totalAdjustments++
    }
  }
  const demandasNoMes = demandIds.size
  const pecasComAjuste = demandsWithAdjustment.size
  return {
    demandasNoMes,
    pecasComAjuste,
    percentComAjuste: demandasNoMes > 0 ? Math.round((pecasComAjuste / demandasNoMes) * 100) : 0,
    ajustesMediosPorPeca: demandasNoMes > 0 ? Math.round((totalAdjustments / demandasNoMes) * 10) / 10 : 0,
  }
}
