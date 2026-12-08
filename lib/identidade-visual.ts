// Validador puro do PATCH /api/escritorio/identidade-visual.
// Fica em lib/ pra o vitest (que varre lib/**/*.test.ts) alcançar os testes.

export interface IdentidadeVisualPatch { cor_primaria: string | null; nome_fantasia_pdf: string | null }

export type ValidationResult =
  | { ok: true; patch: IdentidadeVisualPatch }
  | { ok: false; status: number; error: string; field?: string }

export function validateIdentityPatch(body: unknown): ValidationResult {
  if (!body || typeof body !== 'object') return { ok: false, status: 400, error: 'Corpo inválido.' }
  const b = body as Record<string, unknown>

  let cor: string | null = null
  if (b.corPrimaria !== undefined && b.corPrimaria !== null && b.corPrimaria !== '') {
    const v = String(b.corPrimaria)
    if (!/^#[0-9a-fA-F]{6}$/.test(v)) return { ok: false, status: 400, error: 'Cor primária inválida (use #RRGGBB).', field: 'corPrimaria' }
    cor = v.toLowerCase()
  }

  let nome: string | null = null
  if (b.nomeFantasiaPdf !== undefined && b.nomeFantasiaPdf !== null && b.nomeFantasiaPdf !== '') {
    const v = String(b.nomeFantasiaPdf).trim()
    if (v.length < 1 || v.length > 80) return { ok: false, status: 400, error: 'Nome fantasia deve ter entre 1 e 80 caracteres.', field: 'nomeFantasiaPdf' }
    nome = v
  }

  return { ok: true, patch: { cor_primaria: cor, nome_fantasia_pdf: nome } }
}
