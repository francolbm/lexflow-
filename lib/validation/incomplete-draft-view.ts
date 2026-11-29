// Task #18 — Fase C. Formata o payload 422 do /sign (error: 'incomplete_draft')
// para a UI do IncompleteDraftBanner: contagem, truncagem, overflow.
// Puro e sem React: fácil de testar em SSR e isola a lógica do visual.
export interface IncompleteDraftPayload {
  markers?: unknown
}

export interface MarkerView {
  text: string
  line?: number
  truncated: boolean
}

export interface IncompleteDraftView {
  countLabel: string       // "0 lacunas" | "1 lacuna" | "N lacunas"
  visible: MarkerView[]
  overflow: number
  overflowLabel: string    // "" | "… e mais 1 lacuna" | "… e mais N lacunas"
}

const MAX_VISIBLE = 10
const MAX_MARKER_LEN = 80

const pluralLacuna = (n: number) => (n === 1 ? '1 lacuna' : `${n} lacunas`)

export function formatIncompleteDraft(payload: IncompleteDraftPayload): IncompleteDraftView {
  const raw = Array.isArray(payload.markers) ? payload.markers : []

  const parsed: MarkerView[] = []
  for (const m of raw) {
    if (!m || typeof m !== 'object') continue
    const marker = (m as { marker?: unknown }).marker
    if (typeof marker !== 'string' || marker.length === 0) continue
    const lineRaw = (m as { line?: unknown }).line
    const line = typeof lineRaw === 'number' && Number.isFinite(lineRaw) ? lineRaw : undefined
    const truncated = marker.length > MAX_MARKER_LEN
    parsed.push({ text: truncated ? marker.slice(0, MAX_MARKER_LEN) + '…' : marker, line, truncated })
  }

  const visible = parsed.slice(0, MAX_VISIBLE)
  const overflow = Math.max(0, parsed.length - MAX_VISIBLE)
  const overflowLabel = overflow === 0 ? '' : `… e mais ${pluralLacuna(overflow)}`
  return { countLabel: pluralLacuna(parsed.length), visible, overflow, overflowLabel }
}

/** Texto cru original de cada marcador (para tooltip title do <li>, sem truncagem). */
export function originalMarkerText(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return ''
  const marker = (raw as { marker?: unknown }).marker
  return typeof marker === 'string' ? marker : ''
}
