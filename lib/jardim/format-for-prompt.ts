import type { RetrievedChunk } from './retrieve'

/** Formata chunks recuperados em bloco para o prompt, com atribuição da fonte (Portaria CNJ 374/2026 §5º). */
export function formatRetrievedForPrompt(chunks: RetrievedChunk[]): string {
  if (!chunks.length) return ''
  const items = chunks.map(c => {
    const fonte = c.fonte_url ? `${c.urn} (${c.fonte_url})` : c.urn
    return `[${c.codigo} Art. ${c.numero} — score ${c.score.toFixed(2)}]\n${c.texto}\nFonte: ${fonte}\n\n`
  })
  const cnjInstrucao = 'Ao citar qualquer trecho literal acima no texto final da peça, indique a URN entre parênteses. Portaria CNJ 374/2026 §5º.'
  return `FONTES DO JARDIM MURADO - LEGISLAÇÃO\n\n${items.join('')}${cnjInstrucao}`.trimEnd()
}
