import { describe, it, expect, vi } from 'vitest'
import { retrievePrivate, maybeRetrievePrivate } from './retrieve-private'

const fakeEmbed = (async () => ({ embedding: [0.1, 0.2], provider: 'voyage' })) as any

describe('retrievePrivate', () => {
  it('chama match_gap_contributions com target_org passado', async () => {
    const rpcCalls: any[] = []
    const fakeClient = { rpc: (name: string, args: any) => { rpcCalls.push({ name, args }); return Promise.resolve({ data: [], error: null }) } }
    await retrievePrivate('tese sobre nulidade', 'org-123', { client: fakeClient as any, topK: 3, embedImpl: fakeEmbed })
    expect(rpcCalls[0].name).toBe('match_gap_contributions')
    expect(rpcCalls[0].args).toMatchObject({ target_org: 'org-123', match_count: 3 })
  })

  it('devolve [] sem chamar RPC quando query é vazia', async () => {
    const fakeClient = { rpc: vi.fn() }
    const r = await retrievePrivate('   ', 'org-123', { client: fakeClient as any, embedImpl: fakeEmbed })
    expect(r).toEqual([])
    expect(fakeClient.rpc).not.toHaveBeenCalled()
  })
})

describe('maybeRetrievePrivate', () => {
  it('retorna bloco vazio quando flag != true', async () => {
    const retrieve = vi.fn()
    const r = await maybeRetrievePrivate(['x'], 'org-123', { flag: 'false', retrieve })
    expect(r.block).toBe('')
    expect(retrieve).not.toHaveBeenCalled()
  })
})
