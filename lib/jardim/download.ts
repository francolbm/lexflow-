import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { LawSource } from './laws'

const MAIN_BRANCH_URL = 'https://api.github.com/repos/ctresb/leis/branches/main'

export async function downloadLaw(
  source: LawSource,
  sha: string,
  cacheDir: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ markdown: string; fromCache: boolean }> {
  if (!/^[A-Za-z0-9]{3,40}$/.test(sha)) throw new Error(`downloadLaw: sha inválido: ${sha}`)

  const cachePath = join(cacheDir, `${source.codigo}-${sha}.md`)

  if (existsSync(cachePath)) {
    const markdown = await readFile(cachePath, 'utf8')
    return { markdown, fromCache: true }
  }

  const res = await fetchImpl(source.rawUrlOf(sha))
  if (!res.ok) {
    throw new Error(`fetch ${source.codigo}: ${res.status}`)
  }
  const markdown = await res.text()
  if (markdown.length === 0) throw new Error(`downloadLaw: resposta vazia de ${source.codigo}`)

  await mkdir(cacheDir, { recursive: true })
  const tmpPath = `${cachePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2)}`
  await writeFile(tmpPath, markdown, 'utf8')
  await rename(tmpPath, cachePath)
  return { markdown, fromCache: false }
}

export async function resolveMainSha(fetchImpl: typeof fetch = fetch): Promise<string> {
  const res = await fetchImpl(MAIN_BRANCH_URL)
  if (!res.ok) {
    throw new Error(`resolveMainSha: ${res.status}`)
  }
  const body = (await res.json()) as { commit?: { sha?: unknown } } | null
  const sha = body?.commit?.sha
  if (typeof sha !== 'string' || !sha) throw new Error('resolveMainSha: resposta sem commit.sha')
  return sha
}
