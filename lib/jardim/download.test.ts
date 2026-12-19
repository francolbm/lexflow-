import { describe, it, expect, beforeEach } from 'vitest'
import { downloadLaw, resolveMainSha } from './download'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

describe('downloadLaw', () => {
  const source = { codigo: 'TEST', titulo: 'x', githubPath: 'constituicao.md', rawUrlOf: (sha: string) => `https://example/${sha}/x.md` }
  let dir: string
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'jardim-')) })

  it('baixa e cacheia na primeira vez', async () => {
    const fetchImpl = async () => new Response('---\ntitulo: X\n---\n**Art. 1º** texto')
    const r = await downloadLaw(source, 'abc', dir, fetchImpl as any)
    expect(r.fromCache).toBe(false)
    expect(r.markdown).toContain('Art. 1')
  })

  it('reusa o cache na segunda chamada com mesmo sha', async () => {
    let calls = 0
    const fetchImpl = async () => { calls++; return new Response('---\n---\n**Art. 1º** y') }
    await downloadLaw(source, 'abc', dir, fetchImpl as any)
    const r2 = await downloadLaw(source, 'abc', dir, fetchImpl as any)
    expect(calls).toBe(1)
    expect(r2.fromCache).toBe(true)
  })

  it('cache é invalidado quando sha muda', async () => {
    let calls = 0
    const fetchImpl = async () => { calls++; return new Response('x') }
    await downloadLaw(source, 'abc', dir, fetchImpl as any)
    await downloadLaw(source, 'def', dir, fetchImpl as any)
    expect(calls).toBe(2)
  })

  it('lança se fetch não-OK', async () => {
    const fetchImpl = async () => new Response('', { status: 404 })
    await expect(downloadLaw(source, 'abc', dir, fetchImpl as any)).rejects.toThrow(/404/)
  })
})

describe('resolveMainSha', () => {
  it('retorna o sha de main do ctresb/leis', async () => {
    const fetchImpl = async () => new Response(JSON.stringify({ commit: { sha: 'abcdef1234' } }))
    const sha = await resolveMainSha(fetchImpl as any)
    expect(sha).toBe('abcdef1234')
  })

  it('lança se resposta não tem commit.sha', async () => {
    const fetchImpl = async () => new Response(JSON.stringify({ commit: {} }))
    await expect(resolveMainSha(fetchImpl as any)).rejects.toThrow(/commit\.sha/)
  })
})
