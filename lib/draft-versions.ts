// Versões (rascunhos) de uma demanda para a prévia: origem, ordem e pedido de ajuste de cada uma. Funções puras.

export type VersionOrigin = 'ia' | 'ajuste_ia' | 'manual'

export const ORIGIN_LABELS: Record<VersionOrigin, string> = {
  ia: 'Gerada pela IA',
  ajuste_ia: 'Ajuste aplicado pela IA',
  manual: 'Editada pelo escritório',
}

export interface DeliveryRow {
  id: string
  version_no: number
  created_at: string | null
  notes: string | null
  generated_by_ai: boolean | null
  delivery_files?: { id: string; original_name: string | null; mime_type?: string | null }[] | null
  profiles?: { full_name: string | null } | null
}

export interface PreviewVersion {
  id: string
  versionNo: number
  createdAt: string | null
  notes: string | null
  origin: VersionOrigin
  authorName: string | null
  fileId: string | null
  fileName: string | null
  /** texto da versão (só para .txt); null = sem prévia */
  text: string | null
  /** pedido de ajuste do revisor que originou esta versão (só origin = ajuste_ia) */
  adjustmentRequest: string | null
  /** valores/percentuais do pedido de ajuste que não aparecem nesta versão (lib/ai/requested-values) */
  missingRequested: string[]
}

/** Rascunho da IA que aplicou um pedido de ajuste (notes gravadas por lib/ai/produce.ts). */
export function versionOrigin(row: Pick<DeliveryRow, 'generated_by_ai' | 'notes'>): VersionOrigin {
  if (!row.generated_by_ai) return 'manual'
  return (row.notes ?? '').startsWith('Ajuste aplicado') ? 'ajuste_ia' : 'ia'
}

export const isTxt = (name: string | null | undefined) => /\.txt$/i.test(name ?? '')

/**
 * Monta a lista da prévia, da mais nova para a mais antiga.
 * `texts` = texto já baixado por id da versão. `adjustmentRequests` = pedidos do revisor em ordem cronológica
 * (histórico: "→ Ajustes Solicitados"); o k-ésimo pedido casa com a k-ésima versão de ajuste.
 * `missing` = itens do pedido ausentes, por id da versão (audit_logs).
 */
export function buildVersions(
  rows: DeliveryRow[], texts: Record<string, string>, adjustmentRequests: string[] = [], missing: Record<string, string[]> = {},
): PreviewVersion[] {
  const asc = [...rows].sort((a, b) => a.version_no - b.version_no)
  let adjustmentIdx = 0
  const out = asc.map((r): PreviewVersion => {
    const origin = versionOrigin(r)
    const file = r.delivery_files?.[0] ?? null
    return {
      id: r.id, versionNo: r.version_no, createdAt: r.created_at, notes: r.notes, origin,
      authorName: r.profiles?.full_name ?? null,
      fileId: file?.id ?? null, fileName: file?.original_name ?? null,
      text: texts[r.id] ?? null,
      adjustmentRequest: origin === 'ajuste_ia' ? (adjustmentRequests[adjustmentIdx++] ?? null) : null,
      missingRequested: missing[r.id] ?? [],
    }
  })
  return out.reverse()
}

/** Versão exibida: a escolhida (se existir) ou a mais recente. */
export function pickVersion(versions: PreviewVersion[], selectedId: string | null): PreviewVersion | null {
  if (!versions.length) return null
  return versions.find((v) => v.id === selectedId) ?? versions[0]
}

/** Valida o ?ajuste=N da URL: só vale se for um número de versão existente. */
export function adjustmentBannerVersion(param: string | string[] | undefined, versions: PreviewVersion[]): number | null {
  const raw = Array.isArray(param) ? param[0] : param
  const n = Number(raw)
  if (!Number.isInteger(n) || n < 1) return null
  return versions.some((v) => v.versionNo === n) ? n : null
}
