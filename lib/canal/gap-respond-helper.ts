export const MIN_RULING_CHARS = 10
export const MAX_RULING_CHARS = 50_000

export type GapRespondValidation =
  | { ok: true; value: { trainer_ruling: string } }
  | { ok: false; error: string }

export function validateGapRespondPayload(body: unknown): GapRespondValidation {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Corpo inválido.' }
  const raw = (body as Record<string, unknown>).trainer_ruling
  if (typeof raw !== 'string') return { ok: false, error: 'trainer_ruling obrigatório.' }
  const ruling = raw.trim()
  if (ruling.length < MIN_RULING_CHARS) {
    return { ok: false, error: `Resposta deve ter ao menos ${MIN_RULING_CHARS} caracteres.` }
  }
  if (ruling.length > MAX_RULING_CHARS) {
    return { ok: false, error: `Resposta excede ${MAX_RULING_CHARS} caracteres.` }
  }
  return { ok: true, value: { trainer_ruling: ruling } }
}

export function advogadoActionLabel(action: string | null): string {
  switch (action) {
    case 'adapted': return 'advogado adaptou'
    case 'written_free': return 'advogado escreveu livremente'
    case 'ignored': return 'advogado ignorou'
    default: return 'aguardando advogado'
  }
}
