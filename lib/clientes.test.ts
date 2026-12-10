import { describe, it, expect } from 'vitest'
import { normalizeClienteInput, listClientesQueryFromFilters, mapInsertError, handleCreateCliente, handleListClientes, handleGetCliente, handlePatchCliente, handleReport, validateDataNascimento } from './clientes'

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

  // v2_3e (Task #28 adendo Gabriel 10/12): data de nascimento só pra PF, nullable, range [1900-01-01, hoje].
  it('aceita PF com data_nascimento válida', () => {
    const out = normalizeClienteInput({ tipoPessoa: 'PF', nome: 'João', cpfOuCnpj: '11144477735', dataNascimento: '1985-07-22' })
    expect(out.ok).toBe(true)
    if (out.ok) expect(out.value.data_nascimento).toBe('1985-07-22')
  })
  it('PF sem data_nascimento → data_nascimento null', () => {
    const out = normalizeClienteInput({ tipoPessoa: 'PF', nome: 'João', cpfOuCnpj: '11144477735' })
    expect(out.ok).toBe(true)
    if (out.ok) expect(out.value.data_nascimento).toBeNull()
  })
  it('PF com data_nascimento no futuro é recusada', () => {
    const futura = new Date(Date.now() + 86400000 * 365).toISOString().slice(0, 10)
    const out = normalizeClienteInput({ tipoPessoa: 'PF', nome: 'João', cpfOuCnpj: '11144477735', dataNascimento: futura })
    expect(out).toEqual({ ok: false, error: { kind: 'validation', field: 'data_nascimento' } })
  })
  it('PF com data_nascimento antes de 1900 é recusada', () => {
    const out = normalizeClienteInput({ tipoPessoa: 'PF', nome: 'João', cpfOuCnpj: '11144477735', dataNascimento: '1899-12-31' })
    expect(out).toEqual({ ok: false, error: { kind: 'validation', field: 'data_nascimento' } })
  })
  it('PF com data em formato inválido é recusada', () => {
    const out = normalizeClienteInput({ tipoPessoa: 'PF', nome: 'João', cpfOuCnpj: '11144477735', dataNascimento: '22/07/1985' })
    expect(out).toEqual({ ok: false, error: { kind: 'validation', field: 'data_nascimento' } })
  })
  it('PJ ignora data_nascimento silenciosamente (sempre null)', () => {
    const out = normalizeClienteInput({ tipoPessoa: 'PJ', nome: 'ACME', cpfOuCnpj: '11222333000181', dataNascimento: '1985-07-22' })
    expect(out.ok).toBe(true)
    if (out.ok) expect(out.value.data_nascimento).toBeNull()
  })
})

describe('validateDataNascimento', () => {
  it('aceita formato YYYY-MM-DD dentro do range', () => {
    expect(validateDataNascimento('1985-07-22').ok).toBe(true)
    expect(validateDataNascimento('1900-01-01').ok).toBe(true)
  })
  it('recusa formato inválido', () => {
    expect(validateDataNascimento('22/07/1985').ok).toBe(false)
    expect(validateDataNascimento('1985-7-22').ok).toBe(false)
    expect(validateDataNascimento('').ok).toBe(false)
  })
  it('recusa fora do range [1900-01-01, hoje]', () => {
    expect(validateDataNascimento('1899-12-31').ok).toBe(false)
    const amanha = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
    expect(validateDataNascimento(amanha).ok).toBe(false)
  })
})

// v2_3f (Task #28 / Franco 10/12/2026): inativação exige motivo tipo + texto 1-20 chars;
// backend bloqueia se cliente tiver demanda != finalized/canceled; assistant 403.
describe('handlePatchCliente — inativação com motivo e bloqueios', () => {
  const okAccess = { kind: 'operator' as const, organizationId: 'org-1', userId: 'user-1', role: 'lawyer' as const }

  const makePatchService = (opts: { clienteExists?: boolean; tipoPessoa?: 'PF' | 'PJ'; openDemandsCount?: number; updateErr?: unknown } = {}) => {
    const { clienteExists = true, tipoPessoa = 'PF', openDemandsCount = 0, updateErr = null } = opts
    return {
      from: (t: string) => {
        if (t === 'clients') {
          return {
            select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: clienteExists ? { id: 'c1', tipo_pessoa: tipoPessoa } : null }) }) }) }),
            update: () => ({ eq: () => ({ eq: () => ({ select: () => ({ single: async () => ({ data: clienteExists ? { id: 'c1' } : null, error: updateErr }) }) }) }) }),
          }
        }
        if (t === 'demands') {
          return {
            select: () => ({ eq: () => ({ eq: () => ({ not: async () => ({ count: openDemandsCount, error: null }) }) }) }),
          }
        }
        throw new Error('unexpected table: ' + t)
      },
    }
  }

  it('inativa com motivo válido quando não há demanda aberta', async () => {
    const svc = makePatchService({ openDemandsCount: 0 })
    const res = await handlePatchCliente(svc as never, okAccess, 'c1', {
      status: 'inativo', motivoInativacaoTipo: 'cliente_faleceu', motivoInativacaoTexto: 'Faleceu em jun/26',
    })
    expect(res.status).toBe(200)
  })

  it('400 se motivo tipo faltar', async () => {
    const svc = makePatchService()
    const res = await handlePatchCliente(svc as never, okAccess, 'c1', { status: 'inativo', motivoInativacaoTexto: 'qualquer' })
    expect(res.status).toBe(400)
    expect(res.body).toMatchObject({ field: 'motivo_inativacao_tipo' })
  })

  it('400 se motivo tipo inválido', async () => {
    const svc = makePatchService()
    const res = await handlePatchCliente(svc as never, okAccess, 'c1', { status: 'inativo', motivoInativacaoTipo: 'nao_existe' as never, motivoInativacaoTexto: 'x' })
    expect(res.status).toBe(400)
    expect(res.body).toMatchObject({ field: 'motivo_inativacao_tipo' })
  })

  it('400 se texto do motivo vazio', async () => {
    const svc = makePatchService()
    const res = await handlePatchCliente(svc as never, okAccess, 'c1', { status: 'inativo', motivoInativacaoTipo: 'outro', motivoInativacaoTexto: '   ' })
    expect(res.status).toBe(400)
    expect(res.body).toMatchObject({ field: 'motivo_inativacao_texto' })
  })

  it('400 se texto do motivo > 20 chars', async () => {
    const svc = makePatchService()
    const res = await handlePatchCliente(svc as never, okAccess, 'c1', { status: 'inativo', motivoInativacaoTipo: 'outro', motivoInativacaoTexto: 'a'.repeat(21) })
    expect(res.status).toBe(400)
    expect(res.body).toMatchObject({ field: 'motivo_inativacao_texto' })
  })

  it('409 se cliente tem demandas em curso (não finalized/canceled)', async () => {
    const svc = makePatchService({ openDemandsCount: 2 })
    const res = await handlePatchCliente(svc as never, okAccess, 'c1', {
      status: 'inativo', motivoInativacaoTipo: 'caso_encerrado', motivoInativacaoTexto: 'Encerrado',
    })
    expect(res.status).toBe(409)
    expect(res.body).toMatchObject({ hasOpenDemands: true, openDemandsCount: 2 })
  })

  it('reativação (status=ativo) não exige motivo', async () => {
    const svc = makePatchService()
    const res = await handlePatchCliente(svc as never, okAccess, 'c1', { status: 'ativo' })
    expect(res.status).toBe(200)
  })

  it('assistant recebe 403 ao tentar mudar status (regra 10/12)', async () => {
    const svc = makePatchService()
    const res = await handlePatchCliente(svc as never, { ...okAccess, role: 'assistant' as const }, 'c1', {
      status: 'inativo', motivoInativacaoTipo: 'outro', motivoInativacaoTexto: 'x',
    })
    expect(res.status).toBe(403)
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

function makeInsertingService(result: { data?: { id: string } | null; error?: { code?: string } | null; existingOnDuplicate?: unknown }) {
  return {
    from: () => ({
      insert: () => ({ select: () => ({ single: async () => ({ data: result.data ?? null, error: result.error ?? null }) }) }),
      // SELECT só é chamado quando handleCreateCliente precisa olhar o cliente existente após 23505.
      select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: result.existingOnDuplicate ?? null }) }) }) }),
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

  it('POST 409 em duplicata (23505) devolve dados do cliente existente pra UI reativar', async () => {
    const svc = makeInsertingService({
      error: { code: '23505' },
      existingOnDuplicate: { id: 'existing-id', nome: 'João', status: 'inativo', tipo_pessoa: 'PF' },
    })
    const res = await handleCreateCliente(svc as never, okAccess, {
      tipoPessoa: 'PF', nome: 'João', cpfOuCnpj: '111.444.777-35',
    })
    expect(res.status).toBe(409)
    expect(res.body).toMatchObject({
      duplicate: true,
      cliente: { id: 'existing-id', nome: 'João', status: 'inativo', tipo_pessoa: 'PF' },
    })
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

function makeGetService(row: unknown | null) {
  const chain: Record<string, unknown> = {}
  chain.eq = () => chain
  chain.maybeSingle = async () => ({ data: row, error: null })
  return { from: () => ({ select: () => chain }) }
}

function makePatchService(updated: unknown | null, selectRow: unknown | null = { id: 'c1', organization_id: 'org-1', status: 'ativo' }) {
  const getChain: Record<string, unknown> = {}
  getChain.eq = () => getChain
  getChain.maybeSingle = async () => ({ data: selectRow, error: null })

  const updateChain: Record<string, unknown> = {}
  updateChain.eq = () => updateChain
  updateChain.select = () => ({ single: async () => ({ data: updated, error: null }) })

  return {
    from: () => ({
      select: () => getChain,
      update: () => updateChain,
    }),
  }
}

function makeReportService(demands: { status: string; created_at: string }[]) {
  const chain: Record<string, unknown> = {}
  chain.eq = () => chain
  chain.order = async () => ({ data: demands, error: null })
  return { from: () => ({ select: () => chain }) }
}

describe('handleGetCliente', () => {
  const okAccess = { kind: 'operator' as const, organizationId: 'org-1', userId: 'user-1' }

  it('GET 200 quando cliente da mesma org', async () => {
    const svc = makeGetService({ id: 'c1', organization_id: 'org-1', nome: 'X' })
    const res = await handleGetCliente(svc as never, okAccess, 'c1')
    expect(res.status).toBe(200)
  })

  it('GET 404 quando cliente é de outra org (não vaza existência)', async () => {
    // RLS esconde, maybeSingle devolve null
    const svc = makeGetService(null)
    const res = await handleGetCliente(svc as never, okAccess, 'c-outra')
    expect(res.status).toBe(404)
  })

  it('GET 403 jurista_treinador', async () => {
    const svc = makeGetService(null)
    const res = await handleGetCliente(svc as never, { kind: 'forbidden', reason: 'jurista_treinador' }, 'c1')
    expect(res.status).toBe(403)
  })
})

describe('handlePatchCliente', () => {
  const adminAccess = { kind: 'operator' as const, organizationId: 'org-1', userId: 'user-1', role: 'admin' as const }
  const assistentAccess = { kind: 'operator' as const, organizationId: 'org-1', userId: 'u2', role: 'assistant' as const }

  it('PATCH 200 admin muda status', async () => {
    const svc = makePatchService({ id: 'c1', status: 'arquivado' })
    const res = await handlePatchCliente(svc as never, adminAccess, 'c1', { status: 'arquivado' })
    expect(res.status).toBe(200)
  })

  it('PATCH 403 assistant tenta mudar status', async () => {
    const svc = makePatchService(null)
    const res = await handlePatchCliente(svc as never, assistentAccess, 'c1', { status: 'arquivado' })
    expect(res.status).toBe(403)
  })

  it('PATCH 404 cliente inexistente', async () => {
    const svc = makePatchService(null, null)
    const res = await handlePatchCliente(svc as never, adminAccess, 'c-na', { nome: 'X' })
    expect(res.status).toBe(404)
  })

  it('PATCH 400 nome vazio', async () => {
    const svc = makePatchService({ id: 'c1' })
    const res = await handlePatchCliente(svc as never, adminAccess, 'c1', { nome: '   ' })
    expect(res.status).toBe(400)
  })
})

describe('handleReport', () => {
  const okAccess = { kind: 'operator' as const, organizationId: 'org-1', userId: 'u1' }

  it('report conta demandas por status + total + última atividade', async () => {
    const svc = makeReportService([
      { status: 'finalized', created_at: '2026-11-10T00:00:00Z' },
      { status: 'in_ai_production', created_at: '2026-12-01T00:00:00Z' },
      { status: 'finalized', created_at: '2026-12-05T00:00:00Z' },
    ])
    const res = await handleReport(svc as never, okAccess, 'c1')
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      total: 3,
      porStatus: { finalized: 2, in_ai_production: 1 },
      ultimaAtividade: '2026-12-05T00:00:00Z',
    })
  })

  it('report sem demandas', async () => {
    const svc = makeReportService([])
    const res = await handleReport(svc as never, okAccess, 'c1')
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ total: 0, ultimaAtividade: null })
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
