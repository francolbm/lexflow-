// Aviso ao revisor (fora da peça): valores em R$ e percentuais citados no pedido de ajuste que não aparecem
// na versão gerada. Só confere presença: não valida a conta nem a posição do número. Funções puras.

// "R$ 38.500,00", "R$ 38500" ou "R$ 38,5 mil"
const MONEY = /R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?(?:\s*(mil|milhão|milhões)(?![A-Za-zÀ-ÿ]))?/gi
// "5,2%", "5.2 %" ou "5,2 por cento"
const PERCENT = /(\d+(?:[.,]\d+)?)\s*(?:%|por\s+cento)/gi

interface Found { key: string; raw: string }

function findValues(text: string): Found[] {
  const money = Array.from(text.matchAll(MONEY), (m) => {
    const scale = !m[3] ? 1 : m[3].toLowerCase() === 'mil' ? 1_000 : 1_000_000
    const value = Number(`${m[1].replace(/\./g, '')}.${m[2] ?? '0'}`) * scale
    return { key: `R$${Math.round(value * 100)}`, raw: m[0] }
  })
  const percent = Array.from(text.matchAll(PERCENT), (m) => ({ key: `%${Number(m[1].replace(',', '.'))}`, raw: m[0] }))
  return [...money, ...percent]
}

/** Itens do pedido (como o revisor escreveu, sem repetição) que não aparecem no texto da versão. */
export function findMissingRequested(request: string, versionText: string): string[] {
  const present = new Set(findValues(versionText).map((v) => v.key))
  const missing = new Map<string, string>()
  for (const { key, raw } of findValues(request)) {
    if (!present.has(key) && !missing.has(key)) missing.set(key, raw)
  }
  return Array.from(missing.values())
}
