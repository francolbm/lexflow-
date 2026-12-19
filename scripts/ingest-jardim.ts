// CLI de ingestão idempotente do Jardim Murado (Fase 0).
// Uso: npx tsx --env-file=.env.jardim.local scripts/ingest-jardim.ts [--codigo=CPC] [--dry-run]
import { createClient } from '@supabase/supabase-js'
import { LAWS_FASE_0 } from '../lib/jardim/laws'
import { downloadLaw, resolveMainSha } from '../lib/jardim/download'
import {
  parseConstitutionDocument,
  parseLawDocument,
  type ArticleChunk,
  type LawFrontmatter,
} from '../lib/jardim/parser'
import { embed } from '../lib/jardim/embed'

const EMBED_DIM = 1024
const CONCURRENCY = 10
const CACHE_DIR = '_to_delete/jardim-cache'

export interface EmbeddedChunk {
  chunk: ArticleChunk
  embedding: number[]
  provider: 'voyage' | 'openai'
}

export function chunksToUpsertRows(embedded: EmbeddedChunk[]) {
  const seen = new Set<string>()
  const rows: Array<{
    codigo: string
    numero: string
    texto: string
    materia: unknown
    revogado: boolean
    urn: string
    ementa_lei: string
    fonte_url: string | null
    baixado_em: string
    embedding: string
    embedding_provider: 'voyage' | 'openai'
  }> = []
  for (const { chunk, embedding, provider } of embedded) {
    if (embedding.length !== EMBED_DIM) {
      throw new Error(
        `chunksToUpsertRows: embedding dim ${embedding.length} !== ${EMBED_DIM} em ${chunk.codigo} Art. ${chunk.numero}`,
      )
    }
    const key = `${chunk.codigo}::${chunk.numero}`
    if (seen.has(key)) continue
    seen.add(key)
    rows.push({
      codigo: chunk.codigo,
      numero: chunk.numero,
      texto: chunk.texto,
      materia: chunk.materia as unknown,
      revogado: chunk.revogado,
      urn: chunk.urn,
      ementa_lei: chunk.ementa_lei,
      fonte_url: (chunk.fonte_url ?? null) as string | null,
      baixado_em: chunk.baixado_em,
      embedding: JSON.stringify(embedding),
      embedding_provider: provider,
    })
  }
  return rows
}

function isLocalHost(url: string): boolean {
  try {
    const u = new URL(url)
    return u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '[::1]'
  } catch {
    return false
  }
}

function buildMetaCF(): LawFrontmatter {
  return {
    titulo: 'Constituição da República Federativa do Brasil de 1988',
    tipo: '',
    numero: '',
    data: '',
    versao_texto: '',
    urn: 'urn:lex:br:federal:constituicao:1988-10-05;1988',
    fonte: 'https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm',
    baixado_em: new Date().toISOString().slice(0, 10),
  }
}

function buildMetaADCT(): LawFrontmatter {
  return {
    titulo: 'Ato das Disposições Constitucionais Transitórias',
    tipo: '',
    numero: '',
    data: '',
    versao_texto: '',
    urn: 'urn:lex:br:federal:ato.disposicoes.constitucionais.transitorias:1988-10-05;1988',
    fonte: 'https://www.planalto.gov.br/ccivil_03/constituicao/constituicaocompilado.htm',
    baixado_em: new Date().toISOString().slice(0, 10),
  }
}

const ADCT_HEADER_RE = /^#\s+ATO\s+DAS\s+DISPOSI[ÇC][ÕO]ES\s+CONSTITUCIONAIS\s+TRANSIT[ÓO]RIAS\s*$/mi

export function splitConstitutionMarkdown(markdown: string): { cf: string; adct: string } {
  const match = ADCT_HEADER_RE.exec(markdown)
  if (!match) {
    throw new Error('splitConstitutionMarkdown: header "ATO DAS DISPOSIÇÕES CONSTITUCIONAIS TRANSITÓRIAS" não encontrado')
  }
  return {
    cf: markdown.slice(0, match.index),
    adct: markdown.slice(match.index + match[0].length),
  }
}

async function embedAll(chunks: ArticleChunk[]): Promise<EmbeddedChunk[]> {
  const out: EmbeddedChunk[] = []
  for (let i = 0; i < chunks.length; i += CONCURRENCY) {
    const window = chunks.slice(i, i + CONCURRENCY)
    const results = await Promise.all(window.map((c) => embed(c.texto)))
    results.forEach((r, j) => out.push({ chunk: window[j], embedding: r.embedding, provider: r.provider }))
  }
  return out
}

async function main() {
  const args = process.argv.slice(2)
  const codigoArg = args.find((a) => a.startsWith('--codigo='))?.split('=')[1]
  const dryRun = args.includes('--dry-run')
  const allowRemote = args.includes('--allow-remote')

  const laws = codigoArg ? LAWS_FASE_0.filter((l) => l.codigo === codigoArg) : LAWS_FASE_0
  if (laws.length === 0) throw new Error(`código desconhecido: ${codigoArg}`)

  let supabase: ReturnType<typeof createClient> | null = null
  if (!dryRun) {
    const url = process.env.SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !key) {
      throw new Error('SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY devem estar definidos (ex: --env-file=.env.jardim.local)')
    }
    if (!isLocalHost(url) && !allowRemote) {
      throw new Error(
        `ingestão remota bloqueada (URL ${url}). Para gravar em produção, passar --allow-remote (requer autorização digitada do Franco).`,
      )
    }
    supabase = createClient(url, key, { auth: { persistSession: false } })
  }

  const sha = await resolveMainSha()
  console.log(`ctresb/leis main sha: ${sha}`)

  for (const law of laws) {
    const t0 = Date.now()
    const { markdown } = await downloadLaw(law, sha, CACHE_DIR)
    let parsed
    if (law.codigo === 'CF') {
      const { cf } = splitConstitutionMarkdown(markdown)
      parsed = parseConstitutionDocument(cf, 'CF', buildMetaCF())
    } else if (law.codigo === 'ADCT') {
      const { adct } = splitConstitutionMarkdown(markdown)
      parsed = parseConstitutionDocument(adct, 'ADCT', buildMetaADCT())
    } else {
      parsed = parseLawDocument(markdown, law.codigo)
    }

    if (dryRun || !supabase) {
      console.log(`[dry-run] ${law.codigo}: would upsert ${parsed.chunks.length} chunks`)
      continue
    }

    const embedded = await embedAll(parsed.chunks)
    const rows = chunksToUpsertRows(embedded)
    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await supabase
        .from('knowledge_chunks')
        .upsert(rows.slice(i, i + 200) as never[], { onConflict: 'codigo,numero' })
      if (error) throw new Error(`upsert ${law.codigo}: ${error.message}`)
    }

    const voyage = embedded.filter((e) => e.provider === 'voyage').length
    console.log(
      JSON.stringify({
        codigo: law.codigo,
        total_chunks: rows.length,
        voyage_count: voyage,
        openai_fallback_count: rows.length - voyage,
        duration_ms: Date.now() - t0,
      }),
    )
  }
}

if (/ingest-jardim\.ts$/.test(process.argv[1] ?? '')) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
