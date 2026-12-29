// Higiene editorial do rascunho antes de entregar ao revisor.
// Motivação: demanda 630848ff teve caractere cirílico 'федеral' dentro de
// 'Federal' e parágrafos inteiros com '[A COMPLETAR ...]'. O Dr. Gabriel
// rejeitou citando esses ruídos como defeitos de treinamento.

// Caracteres não-latinos que não têm razão de aparecer num texto PT-BR:
// cirílico (U+0400-U+04FF), grego (U+0370-U+03FF), hebraico (U+0590-U+05FF),
// árabe (U+0600-U+06FF), CJK (U+3000-U+9FFF).
// Mantém latim básico, latim estendido (acentos PT-BR) e pontuação comum.
const FOREIGN_SCRIPT_RE =
  /[\u0370-\u03FF\u0400-\u04FF\u0590-\u05FF\u0600-\u06FF\u3000-\u9FFF]/g

// Caracteres invisíveis: zero-width space/joiner/non-joiner, BOM etc.
// Também o soft hyphen (U+00AD) que se cola em meio a palavras.
const INVISIBLE_RE = /[\u200B-\u200F\u2028-\u202F\u2060\u00AD\uFEFF]/g

// Linha composta SÓ por marcador [A COMPLETAR …] ou [COMPLETAR …] etc.
// Uma menção dentro de uma frase legítima do texto não é removida.
const COMPLETAR_LINE_RE = /^[\s*>-]*\[\s*(?:A\s+)?COMPLETAR\b[^\]]*\]\s*$/gim

export interface SanitizeReport {
  foreignScriptCount: number
  invisibleCount: number
  completarLinesRemoved: number
}

export function sanitizeDraft(text: string): { text: string; report: SanitizeReport } {
  const foreignScriptCount = (text.match(FOREIGN_SCRIPT_RE) || []).length
  const invisibleCount = (text.match(INVISIBLE_RE) || []).length
  let completarLinesRemoved = 0

  let out = text.replace(FOREIGN_SCRIPT_RE, '')
  out = out.replace(INVISIBLE_RE, '')
  out = out.replace(COMPLETAR_LINE_RE, () => {
    completarLinesRemoved += 1
    return ''
  })
  // colapsa 3+ quebras seguidas (surgem quando removemos linhas inteiras)
  out = out.replace(/\n{3,}/g, '\n\n')

  return {
    text: out,
    report: { foreignScriptCount, invisibleCount, completarLinesRemoved },
  }
}
