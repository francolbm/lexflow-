// Parser de leis em formato Markdown + YAML frontmatter do repo github.com/ctresb/leis.
// Fatia um arquivo de lei em chunks por artigo, acumulando a hierarquia de headings
// (PARTE / LIVRO / TÍTULO / CAPÍTULO / SEÇÃO) como breadcrumb de matéria.
//
// Metadados do chunk guardam urn + fonte_url + baixado_em pra atender à Portaria CNJ
// 374/2026 §5º (atribuição de fonte obrigatória em qualquer uso de dado jurídico).

export interface LawFrontmatter {
  titulo: string
  tipo: string
  numero: string
  data: string
  ementa?: string
  situacao?: string
  revogada?: boolean
  versao_texto: string
  urn: string
  fonte: string
  baixado_em: string
}

export interface ArticleChunk {
  codigo: string
  numero: string
  texto: string
  materia: string[]
  revogado: boolean
  urn: string
  ementa_lei: string
  fonte_url: string
  baixado_em: string
}

export interface ParsedLaw {
  meta: LawFrontmatter
  chunks: ArticleChunk[]
}

const FRONTMATTER_DELIM = '---'

// Parseia o bloco YAML simples (sem suporte a anchors/arrays complexos — o repo não usa).
// Cada linha é `chave: valor` ou `chave: "valor com aspas"`. Datas e booleans entram como string
// e são convertidos por acessores específicos.
export function parseFrontmatter(markdown: string): LawFrontmatter {
  const trimmed = markdown.replace(/^﻿/, '').trimStart()
  if (!trimmed.startsWith(FRONTMATTER_DELIM)) {
    throw new Error('frontmatter ausente: arquivo não começa com ---')
  }
  const afterOpen = trimmed.slice(FRONTMATTER_DELIM.length)
  const closeIdx = afterOpen.indexOf(`\n${FRONTMATTER_DELIM}`)
  if (closeIdx === -1) {
    throw new Error('frontmatter sem fechamento: não encontrei --- de fim')
  }
  const yamlBlock = afterOpen.slice(0, closeIdx)
  const raw: Record<string, string> = {}
  for (const line of yamlBlock.split('\n')) {
    const match = /^([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*(.*)$/.exec(line)
    if (!match) continue
    const key = match[1]
    let value = match[2].trim()
    if (value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1)
    }
    raw[key] = value
  }

  const required = ['titulo', 'tipo', 'numero', 'data', 'versao_texto', 'urn', 'fonte', 'baixado_em'] as const
  for (const k of required) {
    if (!raw[k]) throw new Error(`frontmatter inválido: campo obrigatório "${k}" ausente`)
  }

  return {
    titulo: raw.titulo,
    tipo: raw.tipo,
    numero: raw.numero,
    data: raw.data,
    ementa: raw.ementa,
    situacao: raw.situacao,
    revogada: raw.revogada === undefined ? undefined : raw.revogada === 'true',
    versao_texto: raw.versao_texto,
    urn: raw.urn,
    fonte: raw.fonte,
    baixado_em: raw.baixado_em,
  }
}

// Regex do marcador de artigo. Captura em dois grupos (número + sufixo letra opcional):
//   - cardinal (Art. 186) e ordinal (Art. 1º ou Art. 9o — "o" minúscula vem de OCR)
//   - separador de milhar BR (Art. 1.000)
//   - sufixo letra em qualquer combinação (Art. 206-A, Art. 1.079-A, Art. 8º-A)
//   - ponto final após o número (Art. 186.) é opcional pois varia na fonte
// O marcador vive em linha própria. O "ordinal" (º/o) é só convenção de leitura e é descartado;
// o identificador canônico é número puro + sufixo letra quando houver (ex.: "8-A" para "Art. 8º-A").
const ARTIGO_RE = /^\*\*Art\.\s+(\d+(?:\.\d+)*)(?:[ºo])?([-–][A-Z]+)?\.?\*\*\s*/m

// Heading ATX: `#`, `##`, `###`, `####`, `#####`. `#` (nível 1) é só o título da lei,
// ignorado como "matéria". Headings de nível 2+ compõem o breadcrumb.
//
// Peculiaridade do repo ctresb/leis: no Código Civil, "## PARTE GERAL" e "## LIVRO I" estão no
// mesmo nível de heading (ambos ##), mas são conceitualmente aninhados (PARTE contém LIVROS).
// Por isso o breadcrumb é composto por KEYWORD JURÍDICA, não por nível ATX: quando aparece
// "## LIVRO I" depois de "## PARTE GERAL", acumulamos (palavras-chave diferentes). Quando
// aparece "## LIVRO II" depois de "## LIVRO I", substituímos (mesma palavra-chave).
const HEADING_RE = /^(#{1,6})\s+(.*)$/
const HIERARQUIA_KEYWORDS = ['PARTE', 'LIVRO', 'TÍTULO', 'CAPÍTULO', 'SEÇÃO', 'SUBSEÇÃO'] as const
const ABRE_KEYWORD_RE = /^([A-ZÁÂÃÉÊÍÓÔÕÚÇ]+)/

// Revogação: artigo cujo corpo é APENAS uma nota em itálico começando com "(Revogado"
// (com ou sem espaço, com variações de capitalização).
const REVOGADO_RE = /^\s*\*\(revogad[oa]/i

export function parseArticles(
  corpus: string,
  meta: LawFrontmatter,
  codigo: string,
): ArticleChunk[] {
  const lines = corpus.split('\n')
  const materia: string[] = []
  const chunks: ArticleChunk[] = []
  let current: { numero: string; buffer: string[] } | null = null

  const flush = (): void => {
    if (!current) return
    const texto = current.buffer.join('\n').trim()
    const body = texto.replace(/^\*\*Art\.\s+\S+\*\*\s*/, '')
    const revogado = REVOGADO_RE.test(body.trim())
    chunks.push({
      codigo,
      numero: current.numero,
      texto,
      materia: [...materia],
      revogado,
      urn: meta.urn,
      ementa_lei: meta.ementa ?? '',
      fonte_url: meta.fonte,
      baixado_em: meta.baixado_em,
    })
    current = null
  }

  for (const line of lines) {
    const artigoMatch = ARTIGO_RE.exec(line)
    const headingMatch = HEADING_RE.exec(line)

    if (artigoMatch) {
      flush()
      const numero = artigoMatch[1] + (artigoMatch[2] ?? '').replace('–', '-')
      current = { numero, buffer: [line] }
      continue
    }

    if (headingMatch) {
      flush()
      const level = headingMatch[1].length
      const title = headingMatch[2].trim()
      if (level === 1) {
        // Título da lei — não entra no breadcrumb.
        materia.length = 0
        continue
      }
      const kwMatch = ABRE_KEYWORD_RE.exec(title)
      const kw = kwMatch ? (kwMatch[1] as string) : null
      if (kw && (HIERARQUIA_KEYWORDS as readonly string[]).includes(kw)) {
        // Hierarquia jurídica: substitui o item que começa com a mesma keyword, trunca os
        // descendentes abaixo dele (uma nova SEÇÃO não arrasta a antiga Subseção).
        const idx = materia.findIndex((m) => ABRE_KEYWORD_RE.exec(m)?.[1] === kw)
        if (idx === -1) {
          materia.push(title)
        } else {
          materia.length = idx
          materia.push(title)
        }
      } else {
        // Heading que não bate em keyword jurídica: comportamento padrão por nível ATX.
        const depth = level - 2
        materia.length = Math.min(materia.length, depth)
        materia[depth] = title
      }
      continue
    }

    if (current) {
      current.buffer.push(line)
    }
  }

  flush()
  return chunks
}

export function parseLawDocument(markdown: string, codigo: string): ParsedLaw {
  const meta = parseFrontmatter(markdown)
  const bodyStart = markdown.indexOf(`\n${FRONTMATTER_DELIM}`, markdown.indexOf(FRONTMATTER_DELIM) + FRONTMATTER_DELIM.length)
  const body = bodyStart === -1 ? markdown : markdown.slice(bodyStart + FRONTMATTER_DELIM.length + 1)
  const chunks = parseArticles(body, meta, codigo)
  return { meta, chunks }
}

// A `constituicao.md` da raiz do repo ctresb/leis é o único documento SEM YAML frontmatter
// (exceção documentada no README deles — "o documento único de topo"). Este helper recebe o
// corpo markdown direto e um metadata fixo da CF, pra integrar no mesmo pipeline.
export function parseConstitutionDocument(
  markdown: string,
  codigo: string,
  meta: LawFrontmatter,
): ParsedLaw {
  const body = markdown.replace(/^﻿/, '').trimStart()
  const chunks = parseArticles(body, meta, codigo)
  return { meta, chunks }
}
