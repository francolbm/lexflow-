// Task #18: marcadores de lacuna que NÃO podem sair numa peça assinada.
// A regra anti-invenção (Fix B, commit 0e5c17d) gera '[A COMPLETAR: ...]' de propósito quando falta fonte;
// aqui garantimos que nenhuma peça com esses marcadores seja assinada por engano (o /sign bloqueia).
export interface DetectedMarker {
  marker: string
  line: number
}

const INCOMPLETE_MARKERS: RegExp[] = [
  /\[A\s+COMPLETAR\b[^\]]*\]/gi,                        // [A COMPLETAR] e [A COMPLETAR: ...]
  /\[Nome\s+d[oa](?:\(a\))?\s+Advogad[oa][^\]]*\]/gi,   // [Nome do Advogado] / [Nome do(a) Advogado(a)] / [Nome da Advogada]
  /\[data\s+por\s+completar\]/gi,
  /\[_{3,}\]/g,                                         // [________] genérico
  /\[preencher\b[^\]]*\]/gi,
]

/** Marcadores de lacuna no texto, com a linha (1-based). Spans sobrepostos na mesma linha
 *  colapsam no mais externo (o mais longo vence; o interno não conta de novo). */
export function detectIncompleteMarkers(text: string): DetectedMarker[] {
  const lines = text.split('\n')
  const found: DetectedMarker[] = []
  for (let i = 0; i < lines.length; i++) {
    const spans: { start: number; end: number; marker: string }[] = []
    for (const pattern of INCOMPLETE_MARKERS) {
      pattern.lastIndex = 0 // regex global reaproveitado entre linhas: zera o cursor
      let m: RegExpExecArray | null
      while ((m = pattern.exec(lines[i])) !== null) {
        spans.push({ start: m.index, end: m.index + m[0].length, marker: m[0] })
        if (m.index === pattern.lastIndex) pattern.lastIndex++ // nunca trava em match vazio
      }
    }
    // mais externo primeiro (início menor, depois mais longo); descarta quem sobrepõe um já mantido
    spans.sort((a, b) => a.start - b.start || b.end - a.end)
    const kept: typeof spans = []
    for (const s of spans) {
      if (kept.some((k) => s.start < k.end && k.start < s.end)) continue
      kept.push(s)
    }
    for (const s of kept) found.push({ marker: s.marker, line: i + 1 })
  }
  return found
}
