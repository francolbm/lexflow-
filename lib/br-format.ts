// Validação e máscaras brasileiras, puras (sem React/servidor): usadas pelo backend das filiais
// (lib/filial.ts) e pelo wizard no navegador, para a regra ser uma só.

export const UFS = [
  'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE',
  'PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO',
] as const

export function onlyDigits(v: string): string {
  return v.replace(/\D/g, '')
}

export function isValidCnpj(raw: string): boolean {
  const d = onlyDigits(raw)
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false
  const calc = (len: number) => {
    let sum = 0
    let pos = len - 7
    for (let i = 0; i < len; i++) {
      sum += Number(d[i]) * pos--
      if (pos < 2) pos = 9
    }
    const r = sum % 11
    return r < 2 ? 0 : 11 - r
  }
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13])
}

export function isValidCpf(raw: string): boolean {
  const d = onlyDigits(raw)
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false
  const calc = (len: number) => {
    let sum = 0
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i)
    const r = (sum * 10) % 11
    return r === 10 ? 0 : r
  }
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10])
}

/** Máscara progressiva: 000.000.000-00 */
export function maskCpf(v: string): string {
  const d = onlyDigits(v).slice(0, 11)
  if (d.length <= 3) return d
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

/** Máscara progressiva: 00.000.000/0000-00 */
export function maskCnpj(v: string): string {
  const d = onlyDigits(v).slice(0, 14)
  if (d.length <= 2) return d
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
}

/** Valida telefone BR: 10 dígitos (fixo) ou 11 (celular, nono dígito 9). DDD precisa começar em 1-9 e segundo dígito 1-9. */
export function isValidPhoneBR(raw: string): boolean {
  const d = onlyDigits(raw)
  if (d.length !== 10 && d.length !== 11) return false
  if (/^(\d)\1+$/.test(d)) return false
  const ddd = Number(d.slice(0, 2))
  if (!(ddd >= 11 && ddd <= 99 && d[1] !== '0')) return false
  if (d.length === 11 && d[2] !== '9') return false
  return true
}

/** Máscara progressiva de telefone BR: (11) 2345-6789 fixo ou (11) 91234-5678 celular. */
export function maskPhoneBR(v: string): string {
  const d = onlyDigits(v).slice(0, 11)
  if (d.length === 0) return ''
  if (d.length <= 2) return `(${d}`
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

/** Máscara progressiva: 00000-000 */
export function maskCep(v: string): string {
  const d = onlyDigits(v).slice(0, 8)
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d
}

/** Centavos -> "R$ 598,20" */
export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

/** ISO -> "12/12/2026" no fuso de Brasília (o mesmo usado nas demais telas). "—" se vazio/inválido. */
export function formatDateBR(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
}
