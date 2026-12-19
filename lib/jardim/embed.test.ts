import { describe, it, expect, vi } from 'vitest'
import { embed } from './embed'

function mockFetch(responses: Array<{ url: 'voyage' | 'openai'; status: number; body?: unknown; delayMs?: number }>) {
  let i = 0
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const expected = responses[i++]
    if (!expected) throw new Error(`Chamada fetch inesperada (nenhum mock restante): ${url}`)
    if (expected.url === 'voyage' && !url.includes('voyageai.com')) {
      throw new Error(`Esperava Voyage, veio ${url}`)
    }
    if (expected.url === 'openai' && !url.includes('openai.com')) {
      throw new Error(`Esperava OpenAI, veio ${url}`)
    }
    if (expected.delayMs) {
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(resolve, expected.delayMs)
        init?.signal?.addEventListener('abort', () => {
          clearTimeout(t)
          reject(new DOMException('aborted', 'AbortError'))
        })
      })
    }
    return new Response(JSON.stringify(expected.body ?? {}), { status: expected.status })
  })
}

const voyageOkBody = { data: [{ embedding: new Array(1024).fill(0.1) }], usage: { total_tokens: 10 } }
const openaiOkBody = { data: [{ embedding: new Array(1024).fill(0.2) }], usage: { total_tokens: 10 } }

describe('embed — golden path (Voyage responde)', () => {
  it('usa Voyage quando responde 200 dentro do timeout', async () => {
    const fetchImpl = mockFetch([{ url: 'voyage', status: 200, body: voyageOkBody }])
    const result = await embed('texto teste', { fetchImpl, voyageKey: 'x', openaiKey: 'y' })
    expect(result.provider).toBe('voyage')
    expect(result.embedding).toHaveLength(1024)
    expect(result.embedding[0]).toBe(0.1)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })
})

describe('embed — circuit breaker (fallback)', () => {
  it('cai pra OpenAI quando Voyage retorna 500', async () => {
    const fetchImpl = mockFetch([
      { url: 'voyage', status: 500, body: { error: 'server error' } },
      { url: 'openai', status: 200, body: openaiOkBody },
    ])
    const result = await embed('texto teste', { fetchImpl, voyageKey: 'x', openaiKey: 'y' })
    expect(result.provider).toBe('openai')
    expect(result.embedding[0]).toBe(0.2)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('cai pra OpenAI quando Voyage retorna 429 (rate limit)', async () => {
    const fetchImpl = mockFetch([
      { url: 'voyage', status: 429, body: { error: 'rate limit' } },
      { url: 'openai', status: 200, body: openaiOkBody },
    ])
    const result = await embed('texto teste', { fetchImpl, voyageKey: 'x', openaiKey: 'y' })
    expect(result.provider).toBe('openai')
  })

  it('cai pra OpenAI quando Voyage estoura timeout', async () => {
    const fetchImpl = mockFetch([
      { url: 'voyage', status: 200, body: voyageOkBody, delayMs: 200 },
      { url: 'openai', status: 200, body: openaiOkBody },
    ])
    const result = await embed('texto teste', { fetchImpl, voyageKey: 'x', openaiKey: 'y', voyageTimeoutMs: 50 })
    expect(result.provider).toBe('openai')
  })

  it('cai pra OpenAI quando a conexão com Voyage falha (rede)', async () => {
    let i = 0
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (i++ === 0) {
        if (!url.includes('voyageai.com')) throw new Error(`Esperava Voyage, veio ${url}`)
        throw new TypeError('fetch failed')
      }
      return new Response(JSON.stringify(openaiOkBody), { status: 200 })
    })
    const result = await embed('texto teste', { fetchImpl, voyageKey: 'x', openaiKey: 'y' })
    expect(result.provider).toBe('openai')
  })
})

describe('embed — falha total', () => {
  it('propaga erro quando ambos falham', async () => {
    const fetchImpl = mockFetch([
      { url: 'voyage', status: 500, body: {} },
      { url: 'openai', status: 500, body: { error: 'down too' } },
    ])
    await expect(embed('texto', { fetchImpl, voyageKey: 'x', openaiKey: 'y' })).rejects.toThrow(/openai/i)
  })
})

describe('embed — validação de entrada', () => {
  it('rejeita string vazia sem bater em nenhuma API', async () => {
    const fetchImpl = vi.fn()
    await expect(embed('', { fetchImpl, voyageKey: 'x', openaiKey: 'y' })).rejects.toThrow(/texto vazio/i)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('rejeita string só com espaços', async () => {
    const fetchImpl = vi.fn()
    await expect(embed('   \n\t  ', { fetchImpl, voyageKey: 'x', openaiKey: 'y' })).rejects.toThrow(/texto vazio/i)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('rejeita chamada sem chaves configuradas', async () => {
    await expect(embed('texto', { voyageKey: '', openaiKey: '' })).rejects.toThrow(/chave/i)
  })
})

describe('embed — dimensão consistente entre providers', () => {
  it('pede OpenAI com dimensions=1024 pra bater com Voyage (compatibilidade pgvector)', async () => {
    let capturedBody: unknown = null
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('voyageai.com')) return new Response(JSON.stringify({ error: 'down' }), { status: 500 })
      capturedBody = JSON.parse(String(init?.body ?? '{}'))
      return new Response(JSON.stringify(openaiOkBody), { status: 200 })
    })
    await embed('texto', { fetchImpl, voyageKey: 'x', openaiKey: 'y' })
    expect(capturedBody).toMatchObject({ model: 'text-embedding-3-small', dimensions: 1024 })
  })
})
