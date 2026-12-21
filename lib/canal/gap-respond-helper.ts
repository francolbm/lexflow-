export const MIN_RULING_CHARS = 10
export const MAX_RULING_CHARS = 50_000

export type GapRespondValidation =
  | { ok: true; value: { trainer_response: string } }
  | { ok: false; error: string }

export function validateGapRespondPayload(body: unknown): GapRespondValidation {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Corpo inválido.' }
  const raw = (body as Record<string, unknown>).trainer_response
  if (typeof raw !== 'string') return { ok: false, error: 'trainer_response obrigatório.' }
  const ruling = raw.trim()
  if (ruling.length < MIN_RULING_CHARS) {
    return { ok: false, error: `Resposta deve ter ao menos ${MIN_RULING_CHARS} caracteres.` }
  }
  if (ruling.length > MAX_RULING_CHARS) {
    return { ok: false, error: `Resposta excede ${MAX_RULING_CHARS} caracteres.` }
  }
  return { ok: true, value: { trainer_response: ruling } }
}

// Colunas gravadas ao responder (schema real: trainer_response + answered + resolved_at)
export function buildTrainerResponseUpdate(response: string, now: Date = new Date()) {
  const ts = now.toISOString()
  return { trainer_response: response, trainer_response_at: ts, status: 'answered', resolved_at: ts }
}

export function advogadoActionLabel(action: string | null): string {
  switch (action) {
    case 'pending': return 'aguardando advogado'
    case 'adapted': return 'advogado adaptou'
    case 'written_free': return 'advogado escreveu livremente'
    case 'ignored': return 'advogado ignorou'
    default: return 'aguardando advogado'
  }
}
