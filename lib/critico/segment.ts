export interface Trecho {
  id: string
  texto: string
  startOffset: number
  endOffset: number
}

// Segmenta a peça em parágrafos separados por linha em branco. Offsets são
// calculados sobre o texto original; endOffset = startOffset + tamanho do trecho trimado.
export function segmentarPeca(texto: string): Trecho[] {
  const trechos: Trecho[] = []
  const separador = /\n\s*\n/g
  let cursor = 0
  let match: RegExpExecArray | null

  const pushSegmento = (bruto: string, inicio: number) => {
    const limpo = bruto.trim()
    if (limpo === '') return
    const deslocamento = bruto.indexOf(limpo)
    const startOffset = inicio + deslocamento
    trechos.push({
      id: `t${trechos.length}`,
      texto: limpo,
      startOffset,
      endOffset: startOffset + limpo.length,
    })
  }

  while ((match = separador.exec(texto)) !== null) {
    pushSegmento(texto.slice(cursor, match.index), cursor)
    cursor = match.index + match[0].length
  }
  pushSegmento(texto.slice(cursor), cursor)

  return trechos
}
