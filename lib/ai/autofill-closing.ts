// Preenchimento automático do bloco de fecho da peça: local, data, nome+OAB
// do advogado. Substitui placeholders previsíveis emitidos pela IA
// (ex: "[Local]", "[A COMPLETAR: data]"). Lacunas factuais do briefing
// não são tocadas — só placeholders de IDENTIFICAÇÃO do profissional+local.

export interface ClosingData {
  cityUf: string | null       // "São Paulo/SP" ou "São Paulo" — null se faltar
  dateISO: string             // yyyy-MM-dd (a função converte pro extenso)
  advogado: { fullName: string; oabNumber: string; oabUf: string } | null
}

const MESES_PT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
                   'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export function formatDateExtenso(iso: string): string {
  const [y, m, d] = iso.split('-').map((p) => Number(p))
  if (!y || !m || !d || m < 1 || m > 12) return iso
  return `${d} de ${MESES_PT[m - 1]} de ${y}`
}

export function formatAdvogadoLine(a: ClosingData['advogado']): string | null {
  if (!a) return null
  const name = a.fullName.trim()
  const oab = `OAB/${a.oabUf} ${a.oabNumber}`
  return `${name} — ${oab}`
}

// Regexes dos placeholders que SABEMOS como preencher. Qualquer outro
// "[A COMPLETAR: ...]" permanece intacto (são lacunas reais do briefing).
const RE_LOCAL = /\[Local\]/g
const RE_LOCAL_DATA_INLINE = /\[Local\]\s*,\s*\[A\s+COMPLETAR\s*:\s*data\s*\]\s*\.?/gi
const RE_DATA = /\[A\s+COMPLETAR\s*:\s*data\s*\]/gi
const RE_CIDADE_MARKER = /\[A\s+COMPLETAR\s*:\s*(?:cidade|local)\s*\]/gi
const RE_ADVOGADO_MARKER = /\[A\s+COMPLETAR\s*:[^\]]*(?:nome\s+do\s+advogad[oa]|OAB|inscri[çc][ãa]o\s+na\s+OAB)[^\]]*\]/gi
const RE_NOME_ADVOGADO = /\[Nome\s+d[oa](?:\(a\))?\s+Advogad[oa](?:\(a\))?[^\]]*\]/gi

export function autofillClosingBlock(text: string, data: ClosingData): string {
  const dateExtenso = formatDateExtenso(data.dateISO)
  const advogadoLine = formatAdvogadoLine(data.advogado)

  let out = text

  // Caso composto "[Local], [A COMPLETAR: data]" — substitui ambos de uma vez
  // quando temos cidade (senão deixa a data separada e preserva [Local]).
  if (data.cityUf) {
    out = out.replace(RE_LOCAL_DATA_INLINE, `${data.cityUf}, ${dateExtenso}.`)
  }

  // [Local] isolado
  if (data.cityUf) {
    out = out.replace(RE_LOCAL, data.cityUf)
    out = out.replace(RE_CIDADE_MARKER, data.cityUf)
  }

  // [A COMPLETAR: data] isolado
  out = out.replace(RE_DATA, dateExtenso)

  // Nome e OAB do advogado
  if (advogadoLine) {
    out = out.replace(RE_ADVOGADO_MARKER, advogadoLine)
    out = out.replace(RE_NOME_ADVOGADO, advogadoLine)
  }

  return out
}
