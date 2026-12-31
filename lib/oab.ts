// Normaliza a OAB digitada (cadastro e Perfil). Regra pura, sem servidor.
// Número: só dígitos, 1 a 10 (mesma regra do cadastro de filial). UF: uma das 27.
import { UFS, onlyDigits } from './br-format'

export type OabInput = { number?: string | null; uf?: string | null }
export type OabParsed =
  | { ok: true; empty: true }
  | { ok: true; empty: false; oab_number: string; oab_uf: string }
  | { ok: false; error: string }

/** Vazio nos dois = sem OAB (ok). Um sem o outro = erro: sem número E UF ninguém abre demanda. */
export function parseOab(input: OabInput): OabParsed {
  const digits = onlyDigits(input.number ?? '')
  const uf = (input.uf ?? '').trim().toUpperCase()
  if (!digits && !uf) return { ok: true, empty: true }
  if (!digits) return { ok: false, error: 'Informe o número da OAB.' }
  if (digits.length > 10) return { ok: false, error: 'Número da OAB inválido.' }
  if (!uf) return { ok: false, error: 'Selecione a UF da OAB.' }
  if (!(UFS as readonly string[]).includes(uf)) return { ok: false, error: 'UF da OAB inválida.' }
  return { ok: true, empty: false, oab_number: digits, oab_uf: uf }
}
