import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { LawSource } from './laws'

const MAIN_BRANCH_URL = 'https://api.github.com/repos/ctresb/leis/branches/main'

export async function downloadLaw(
  source: LawSource,
  sha: string,
  cacheDir: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ markdown: string; fromCache: boolean }> {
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

  await mkdir(cacheDir, { recursive: true })
  await writeFile(cachePath, markdown, 'utf8')
  return { markdown, fromCache: false }
}

export async function resolveMainSha(fetchImpl: typeof fetch = fetch): Promise<string> {
  const res = await fetchImpl(MAIN_BRANCH_URL)
  if (!res.ok) {
    throw new Error(`resolveMainSha: ${res.status}`)
  }
  const body = (await res.json()) as { commit: { sha: string } }
  return body.commit.sha
}
