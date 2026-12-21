export type GapAction = 'adapted' | 'written_free' | 'ignored'

export interface GapResolveInput {
  action: GapAction
  input?: string
  legal_area?: string
  artigo_lei?: string
}

export type GapResolveValidation =
  | { ok: true; value: GapResolveInput }
  | { ok: false; error: string }

export const MAX_GAP_INPUT_CHARS = 50_000
const ACTIONS: GapAction[] = ['adapted', 'written_free', 'ignored']

function optStr(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined
}

export function validateGapResolvePayload(body: unknown): GapResolveValidation {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Corpo inválido.' }
  const b = body as Record<string, unknown>
  const action = b.action as GapAction
  if (!ACTIONS.includes(action)) return { ok: false, error: 'Ação desconhecida.' }
  if (action === 'ignored') return { ok: true, value: { action } }
  const input = typeof b.input === 'string' ? b.input : ''
  if (!input.trim()) return { ok: false, error: 'input obrigatório para esta ação.' }
  if (input.length > MAX_GAP_INPUT_CHARS) {
    return { ok: false, error: `input excede ${MAX_GAP_INPUT_CHARS} caracteres.` }
  }
  return {
    ok: true,
    value: { action, input, legal_area: optStr(b.legal_area), artigo_lei: optStr(b.artigo_lei) },
  }
}

// Pura. Não toca em status/resolved_at (pertencem ao treinador).
export function buildGapUpdate(
  input: GapResolveInput,
  contribId: string | null = null,
): { advogado_action: GapAction; gap_contribution_id: string | null } {
  return { advogado_action: input.action, gap_contribution_id: contribId }
}
