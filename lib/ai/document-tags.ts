// Parser das tags <documento>/<notas_ao_advogado> introduzidas pelas Regras A e B
// (sessao #3 Jurista Treinador — pos-rejeicao demanda #630848ff, 30/12/2026).

export type ParsedAiOutput = {
  documento: string | null
  notas: string | null
  pendentes: number
  rawHadTags: boolean
}

const DOC_RE = /<documento>([\s\S]*?)<\/documento>/i
const NOTAS_RE = /<notas_ao_advogado>([\s\S]*?)<\/notas_ao_advogado>/i
const PENDENTE_RE = /\[PENDENTE:/g

export function parseAiOutput(text: string): ParsedAiOutput {
  const docMatch = DOC_RE.exec(text)
  const notasMatch = NOTAS_RE.exec(text)
  const documento = docMatch ? docMatch[1].trim() : null
  const notas = notasMatch ? notasMatch[1].trim() : null
  const pendentes = documento ? (documento.match(PENDENTE_RE)?.length ?? 0) : 0
  return { documento, notas, pendentes, rawHadTags: !!(docMatch || notasMatch) }
}

// Fallback para peças de format_version=1 (antes das Regras A+B). Trata o texto
// inteiro como <documento> e deixa notas em null.
export function parseOrFallback(text: string): ParsedAiOutput {
  const parsed = parseAiOutput(text)
  if (parsed.rawHadTags) return parsed
  return {
    documento: text,
    notas: null,
    pendentes: text.match(PENDENTE_RE)?.length ?? 0,
    rawHadTags: false,
  }
}

// Escolhe o parser certo pela format_version gravada na delivery.
export function parseByFormatVersion(text: string, formatVersion: number): ParsedAiOutput {
  if (formatVersion === 2) return parseAiOutput(text)
  return parseOrFallback(text)
}
