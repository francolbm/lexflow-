import { describe, it, expect } from 'vitest'
import { normalizeClienteInput, listClientesQueryFromFilters, mapInsertError, handleCreateCliente, handleListClientes } from './clientes'

describe('normalizeClienteInput', () => {
  it('normaliza CPF (PF) com dígitos e gera formatado', () => {
    const out = normalizeClienteInput({
      tipoPessoa: 'PF', nome: '  João da Silva  ', cpfOuCnpj: '111.444.777-35',
      email: ' joao@x.com ', telefone: ' (11) 99999-0000 ', enderecoCompleto: '', notasInternas: '',
    })
    expect(out.ok).toBe(true)
    if (out.ok) {
      expect(out.value.cpf_ou_cnpj).toBe('11144477735')
      expect(out.value.cpf_ou_cnpj_formatado).toBe('111.444.777-35')
      expect(out.value.nome).toBe('João da Silva')
      expect(out.value.email).toBe('joao@x.com')
      expect(out.value.telefone).toBe('(11) 99999-0000')
    }
  })

  it('normaliza CNPJ (PJ)', () => {
    const out = normalizeClienteInput({
      tipoPessoa: 'PJ', nome: 'ACME Ltda', cpfOuCnpj: '11.222.333/0001-81',
    })
    expect(out.ok).toBe(true)
    if (out.ok) expect(out.value.cpf_ou_cnpj_formatado).toBe('11.222.333/0001-81')
  })

  it('recusa nome vazio', () => {
    const out = normalizeClienteInput({ tipoPessoa: 'PF', nome: '   ', cpfOuCnpj: '11144477735' })
    expect(out).toEqual({ ok: false, error: { kind: 'validation', field: 'nome' } })
  })

  it('recusa CPF inválido no check digit', () => {
    const out = normalizeClienteInput({ tipoPessoa: 'PF', nome: 'X', cpfOuCnpj: '111.444.777-36' })
    expect(out).toEqual({ ok: false, error: { kind: 'validation', field: 'cpf_ou_cnpj' } })
  })

  it('recusa CNPJ inválido no check digit', () => {
    const out = normalizeClienteInput({ tipoPessoa: 'PJ', nome: 'X', cpfOuCnpj: '11.222.333/0001-82' })
    expect(out).toEqual({ ok: false, error: { kind: 'validation', field: 'cpf_ou_cnpj' } })
  })

  it('recusa tipo PF com documento de 14 dígitos', () => {
    const out = normalizeClienteInput({ tipoPessoa: 'PF', nome: 'X', cpfOuCnpj: '11222333000181' })
    expect(out).toEqual({ ok: false, error: { kind: 'validation', field: 'cpf_ou_cnpj' } })
  })
})

describe('mapInsertError', () => {
  it('23505 vira duplicate', () => {
    expect(mapInsertError({ code: '23505' })).toEqual({ kind: 'duplicate' })
  })
  it('outros erros viram unknown', () => {
    expect(mapInsertError({ code: '42P01' })).toEqual({ kind: 'unknown' })
    expect(mapInsertError(null)).toEqual({ kind: 'unknown' })
  })
})

describe('listClientesQueryFromFilters', () => {
  it('status default esconde arquivado', () => {
    const q = listClientesQueryFromFilters({})
    expect(q.status).toEqual(['ativo', 'inativo'])
  })
  it('status explícito passa adiante', () => {
    expect(listClientesQueryFromFilters({ status: 'arquivado' }).status).toEqual(['arquivado'])
    expect(listClientesQueryFromFilters({ status: 'ativo' }).status).toEqual(['ativo'])
  })
  it('busca com dígitos vira ilike por cpf_ou_cnpj', () => {
    const q = listClientesQueryFromFilters({ busca: '111.444' })
    expect(q.cpfPrefix).toBe('111444')
    expect(q.nomePrefix).toBeUndefined()
  })
  it('busca sem dígitos vira ilike por nome_normalized', () => {
    const q = listClientesQueryFromFilters({ busca: 'JOÃO' })
    expect(q.cpfPrefix).toBeUndefined()
    expect(q.nomePrefix).toBe('joao')
  })
  it('paginação default', () => {
    const q = listClientesQueryFromFilters({})
    expect(q.offset).toBe(0)
    expect(q.limit).toBe(25)
  })
  it('paginação explícita', () => {
    const q = listClientesQueryFromFilters({ page: 3, pageSize: 10 })
    expect(q.offset).toBe(20)
    expect(q.limit).toBe(10)
  })
  it('filtro por tipo passa adiante', () => {
    expect(listClientesQueryFromFilters({ tipo: 'PF' }).tipo).toBe('PF')
    expect(listClientesQueryFromFilters({ tipo: 'PJ' }).tipo).toBe('PJ')
  })
})

function makeInsertingService(result: { data?: { id: string } | null; error?: { code?: string } | null }) {
  return {
    from: () => ({
      insert: () => ({ select: () => ({ single: async () => ({ data: result.data ?? null, error: result.error ?? null }) }) }),
      select: () => { throw new Error('not expected in POST path') },
    }),
  }
}

function makeListingService(rows: unknown[], count: number) {
  const chain: Record<string, unknown> = {}
  const method = () => chain
  chain.eq = method
  chain.in = method
  chain.ilike = method
  chain.range = method
  chain.order = async () => ({ data: rows, count, error: null })
  return { from: () => ({ insert: () => { throw new Error('not expected in GET path') }, select: () => chain }) }
}

describe('handleCreateCliente', () => {
  const okAccess = { kind: 'operator' as const, organizationId: 'org-1', userId: 'user-1' }

  it('POST 201 com id novo', async () => {
    const svc = makeInsertingService({ data: { id: 'new-id' } })
    const res = await handleCreateCliente(svc as never, okAccess, {
      tipoPessoa: 'PF', nome: 'João', cpfOuCnpj: '111.444.777-35',
    })
    expect(res.status).toBe(201)
    expect(res.body).toEqual({ id: 'new-id' })
  })

  it('POST 400 com CPF inválido', async () => {
    const svc = makeInsertingService({ data: { id: 'x' } })
    const res = await handleCreateCliente(svc as never, okAccess, {
      tipoPessoa: 'PF', nome: 'João', cpfOuCnpj: '111.111.111-11',
    })
    expect(res.status).toBe(400)
    expect(res.body).toMatchObject({ error: expect.any(String), field: 'cpf_ou_cnpj' })
  })

  it('POST 409 em duplicata (23505)', async () => {
    const svc = makeInsertingService({ error: { code: '23505' } })
    const res = await handleCreateCliente(svc as never, okAccess, {
      tipoPessoa: 'PF', nome: 'João', cpfOuCnpj: '111.444.777-35',
    })
    expect(res.status).toBe(409)
  })

  it('POST 401 sem access (não autenticado)', async () => {
    const svc = makeInsertingService({ data: { id: 'x' } })
    const res = await handleCreateCliente(svc as never, { kind: 'unauthenticated' }, {
      tipoPessoa: 'PF', nome: 'João', cpfOuCnpj: '111.444.777-35',
    })
    expect(res.status).toBe(401)
  })

  it('POST 403 para jurista_treinador', async () => {
    const svc = makeInsertingService({ data: { id: 'x' } })
    const res = await handleCreateCliente(svc as never, { kind: 'forbidden', reason: 'jurista_treinador' }, {
      tipoPessoa: 'PF', nome: 'João', cpfOuCnpj: '111.444.777-35',
    })
    expect(res.status).toBe(403)
  })
})

describe('handleListClientes', () => {
  const okAccess = { kind: 'operator' as const, organizationId: 'org-1', userId: 'user-1' }

  it('GET 200 devolve rows + total', async () => {
    const svc = makeListingService([{ id: 'c1' }, { id: 'c2' }], 2)
    const res = await handleListClientes(svc as never, okAccess, {})
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ rows: [{ id: 'c1' }, { id: 'c2' }], total: 2 })
  })

  it('GET 401 sem access', async () => {
    const svc = makeListingService([], 0)
    const res = await handleListClientes(svc as never, { kind: 'unauthenticated' }, {})
    expect(res.status).toBe(401)
  })

  it('GET 403 para jurista_treinador', async () => {
    const svc = makeListingService([], 0)
    const res = await handleListClientes(svc as never, { kind: 'forbidden', reason: 'jurista_treinador' }, {})
    expect(res.status).toBe(403)
  })
})
