// Helpers da Carteira de Clientes. Puros em `normalize/list/map`; o CRUD usa SupabaseLike
// mínimo pra manter testabilidade sem mockar o cliente inteiro.

import { isValidCpf, isValidCnpj, maskCpf, maskCnpj, onlyDigits } from './br-format'

export type TipoPessoa = 'PF' | 'PJ'
export type ClienteStatus = 'ativo' | 'inativo' | 'arquivado'
export type MotivoInativacaoTipo =
  | 'cliente_faleceu'
  | 'mudou_de_advogado'
  | 'caso_encerrado'
  | 'sem_contato'
  | 'inadimplencia'
  | 'cadastro_duplicado'
  | 'outro'

export const MOTIVOS_INATIVACAO: { value: MotivoInativacaoTipo; label: string }[] = [
  { value: 'cliente_faleceu',    label: 'Cliente faleceu' },
  { value: 'mudou_de_advogado',  label: 'Mudou de advogado/escritório' },
  { value: 'caso_encerrado',     label: 'Caso encerrado' },
  { value: 'sem_contato',        label: 'Sem contato há muito tempo' },
  { value: 'inadimplencia',      label: 'Inadimplência' },
  { value: 'cadastro_duplicado', label: 'Cadastro duplicado' },
  { value: 'outro',              label: 'Outro' },
]

// Status de demanda que BLOQUEIAM a inativação do cliente (regra 10/12/2026):
// "só pode inativar se todas as demandas vinculadas estiverem finalized ou canceled".
const STATUS_DEMANDA_FECHADA = ['finalized', 'canceled'] as const

export interface ClienteInput {
  tipoPessoa: TipoPessoa
  nome: string
  cpfOuCnpj: string
  email?: string
  telefone?: string
  enderecoCompleto?: string
  notasInternas?: string
  dataNascimento?: string  // YYYY-MM-DD; só PF (PJ ignora)
}

export interface ClienteRow {
  id: string
  organization_id: string
  tipo_pessoa: TipoPessoa
  nome: string
  cpf_ou_cnpj: string
  cpf_ou_cnpj_formatado: string | null
  email: string | null
  telefone: string | null
  endereco_completo: string | null
  notas_internas: string | null
  data_nascimento: string | null
  status: ClienteStatus
  motivo_inativacao_tipo: MotivoInativacaoTipo | null
  motivo_inativacao_texto: string | null
  inativado_em: string | null
  inativado_por: string | null
  created_at: string
  updated_at: string
}

export type ClienteError =
  | { kind: 'validation'; field: 'nome' | 'cpf_ou_cnpj' | 'tipo_pessoa' | 'email' | 'status' | 'data_nascimento' | 'motivo_inativacao_tipo' | 'motivo_inativacao_texto' }
  | { kind: 'duplicate' }
  | { kind: 'not_found' }
  | { kind: 'forbidden' }
  | { kind: 'unknown' }

type NormalizedInsert = {
  tipo_pessoa: TipoPessoa
  nome: string
  cpf_ou_cnpj: string
  cpf_ou_cnpj_formatado: string
  email: string | null
  telefone: string | null
  endereco_completo: string | null
  notas_internas: string | null
  data_nascimento: string | null
}

// Valida data ISO YYYY-MM-DD: formato + range [1900-01-01, hoje].
// CHECK do banco só cobre >= 1900-01-01; "não futuro" é regra de aplicação.
export function validateDataNascimento(raw: string): { ok: boolean } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return { ok: false }
  const d = new Date(raw + 'T00:00:00Z')
  if (Number.isNaN(d.getTime())) return { ok: false }
  const min = new Date('1900-01-01T00:00:00Z').getTime()
  const max = new Date().getTime()
  const t = d.getTime()
  return { ok: t >= min && t <= max }
}

export function normalizeClienteInput(input: ClienteInput): { ok: true; value: NormalizedInsert } | { ok: false; error: ClienteError } {
  const nome = (input.nome ?? '').trim()
  if (!nome) return { ok: false, error: { kind: 'validation', field: 'nome' } }

  const digits = onlyDigits(input.cpfOuCnpj ?? '')
  if (input.tipoPessoa === 'PF') {
    if (digits.length !== 11 || !isValidCpf(digits)) return { ok: false, error: { kind: 'validation', field: 'cpf_ou_cnpj' } }
  } else if (input.tipoPessoa === 'PJ') {
    if (digits.length !== 14 || !isValidCnpj(digits)) return { ok: false, error: { kind: 'validation', field: 'cpf_ou_cnpj' } }
  } else {
    return { ok: false, error: { kind: 'validation', field: 'tipo_pessoa' } }
  }

  const email = (input.email ?? '').trim()
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: { kind: 'validation', field: 'email' } }

  // Data de nascimento: só PF pode ter; PJ ignora silenciosamente.
  let dataNascimento: string | null = null
  if (input.tipoPessoa === 'PF') {
    const raw = (input.dataNascimento ?? '').trim()
    if (raw) {
      if (!validateDataNascimento(raw).ok) return { ok: false, error: { kind: 'validation', field: 'data_nascimento' } }
      dataNascimento = raw
    }
  }

  return {
    ok: true,
    value: {
      tipo_pessoa: input.tipoPessoa,
      nome,
      cpf_ou_cnpj: digits,
      cpf_ou_cnpj_formatado: input.tipoPessoa === 'PF' ? maskCpf(digits) : maskCnpj(digits),
      email: email || null,
      telefone: (input.telefone ?? '').trim() || null,
      endereco_completo: (input.enderecoCompleto ?? '').trim() || null,
      notas_internas: (input.notasInternas ?? '').trim() || null,
      data_nascimento: dataNascimento,
    },
  }
}

export function mapInsertError(err: { code?: string } | null | undefined): ClienteError {
  if (err?.code === '23505') return { kind: 'duplicate' }
  return { kind: 'unknown' }
}

export interface ClienteFilters {
  status?: ClienteStatus
  tipo?: TipoPessoa
  busca?: string
  page?: number
  pageSize?: number
}

export interface ClienteListQuery {
  status: ClienteStatus[]
  tipo?: TipoPessoa
  cpfPrefix?: string
  nomePrefix?: string
  offset: number
  limit: number
}

export function listClientesQueryFromFilters(f: ClienteFilters): ClienteListQuery {
  const status: ClienteStatus[] = f.status ? [f.status] : ['ativo', 'inativo']
  const pageSize = Math.max(1, Math.min(100, f.pageSize ?? 25))
  const page = Math.max(1, f.page ?? 1)
  const busca = (f.busca ?? '').trim()
  const digits = onlyDigits(busca)
  const hasDigits = digits.length > 0 && digits.length >= Math.max(1, Math.floor(busca.length * 0.5))
  return {
    status,
    tipo: f.tipo,
    cpfPrefix: hasDigits ? digits : undefined,
    nomePrefix: !hasDigits && busca ? busca.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '') : undefined,
    offset: (page - 1) * pageSize,
    limit: pageSize,
  }
}

// SupabaseLike mínimo (query builder chain). Mantém testes puros.
interface InsertOp { select: (cols: string) => { single: () => Promise<{ data: { id: string } | null; error: { code?: string } | null }> } }
interface SelectOp {
  in: (col: string, vals: unknown[]) => SelectOp
  eq: (col: string, val: unknown) => SelectOp
  ilike: (col: string, pattern: string) => SelectOp
  range: (from: number, to: number) => SelectOp
  order: (col: string, opts?: { ascending: boolean }) => Promise<{ data: ClienteRow[] | null; count: number | null; error: { code?: string } | null }>
}
interface SupabaseLike {
  from: (table: 'clients') => {
    insert: (row: Record<string, unknown>) => InsertOp
    select: (cols: string, opts?: { count?: 'exact' }) => SelectOp
  }
}

export async function createCliente(
  service: SupabaseLike,
  organizationId: string,
  actorId: string,
  input: ClienteInput,
): Promise<{ ok: true; id: string } | { ok: false; error: ClienteError }> {
  const norm = normalizeClienteInput(input)
  if (!norm.ok) return norm
  const row = { ...norm.value, organization_id: organizationId, created_by: actorId, updated_by: actorId }
  const { data, error } = await service.from('clients').insert(row).select('id').single()
  if (error) return { ok: false, error: mapInsertError(error) }
  if (!data) return { ok: false, error: { kind: 'unknown' } }
  return { ok: true, id: data.id }
}

export type OperatorRole = 'admin' | 'lawyer' | 'assistant'

export type ClienteAccess =
  | { kind: 'operator'; organizationId: string; userId: string; role?: OperatorRole }
  | { kind: 'unauthenticated' }
  | { kind: 'forbidden'; reason: 'jurista_treinador' | 'no_org' | 'readonly' }

export interface HandlerResult { status: number; body: unknown }

const ERR_VALIDATION: Record<string, string> = {
  nome: 'Nome é obrigatório.',
  cpf_ou_cnpj: 'CPF ou CNPJ inválido.',
  tipo_pessoa: 'Tipo de pessoa inválido.',
  email: 'E-mail inválido.',
  status: 'Status inválido.',
  data_nascimento: 'Data de nascimento inválida (use AAAA-MM-DD, entre 1900 e hoje).',
  motivo_inativacao_tipo: 'Motivo da inativação é obrigatório.',
  motivo_inativacao_texto: 'Descreva o motivo em até 20 caracteres.',
}

const MOTIVO_VALUES = MOTIVOS_INATIVACAO.map((m) => m.value)

export function isMotivoInativacaoTipo(v: unknown): v is MotivoInativacaoTipo {
  return typeof v === 'string' && MOTIVO_VALUES.includes(v as MotivoInativacaoTipo)
}

export async function handleCreateCliente(
  service: SupabaseLike,
  access: ClienteAccess,
  input: ClienteInput,
): Promise<HandlerResult> {
  if (access.kind === 'unauthenticated') return { status: 401, body: { error: 'Não autenticado.' } }
  if (access.kind === 'forbidden') return { status: 403, body: { error: 'Acesso negado.', reason: access.reason } }

  const r = await createCliente(service, access.organizationId, access.userId, input)
  if (r.ok) return { status: 201, body: { id: r.id } }
  if (r.error.kind === 'validation') return { status: 400, body: { error: ERR_VALIDATION[r.error.field], field: r.error.field } }
  if (r.error.kind === 'duplicate') {
    // Busca o cliente existente pra UI oferecer "reativar + editar" em vez de só mostrar erro.
    // Inclui motivo_inativacao quando aplicável (cliente inativo) pra popup mostrar contexto.
    const digits = onlyDigits(input.cpfOuCnpj ?? '')
    const svcTyped = service as never as {
      from: (t: string) => {
        select: (c: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { maybeSingle: () => Promise<{ data: { id: string; nome: string; status: ClienteStatus; tipo_pessoa: TipoPessoa; motivo_inativacao_tipo: MotivoInativacaoTipo | null; motivo_inativacao_texto: string | null; inativado_em: string | null } | null }> } } }
      }
    }
    const { data: existing } = await svcTyped.from('clients')
      .select('id, nome, status, tipo_pessoa, motivo_inativacao_tipo, motivo_inativacao_texto, inativado_em')
      .eq('organization_id', access.organizationId)
      .eq('cpf_ou_cnpj', digits)
      .maybeSingle()
    return {
      status: 409,
      body: {
        error: 'Já existe cliente com este CPF/CNPJ neste escritório.',
        duplicate: true,
        cliente: existing ?? null,
      },
    }
  }
  return { status: 500, body: { error: 'Erro inesperado ao criar cliente.' } }
}

export async function handleListClientes(
  service: SupabaseLike,
  access: ClienteAccess,
  filters: ClienteFilters,
): Promise<HandlerResult> {
  if (access.kind === 'unauthenticated') return { status: 401, body: { error: 'Não autenticado.' } }
  if (access.kind === 'forbidden') return { status: 403, body: { error: 'Acesso negado.', reason: access.reason } }
  const { rows, total } = await listClientes(service, access.organizationId, filters)
  return { status: 200, body: { rows, total } }
}

export interface ClientePatchInput {
  nome?: string
  email?: string
  telefone?: string
  enderecoCompleto?: string
  notasInternas?: string
  status?: ClienteStatus
  dataNascimento?: string  // YYYY-MM-DD ou '' pra limpar; ignorado se cliente for PJ
  motivoInativacaoTipo?: MotivoInativacaoTipo  // obrigatório quando status muda pra 'inativo'
  motivoInativacaoTexto?: string               // obrigatório junto, 1-20 chars
}

export async function handleGetCliente(
  service: SupabaseLike,
  access: ClienteAccess,
  id: string,
): Promise<HandlerResult> {
  if (access.kind === 'unauthenticated') return { status: 401, body: { error: 'Não autenticado.' } }
  if (access.kind === 'forbidden') return { status: 403, body: { error: 'Acesso negado.', reason: access.reason } }
  const { data } = await (service.from('clients') as never as { select: (c: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { maybeSingle: () => Promise<{ data: ClienteRow | null }> } } } })
    .select('*').eq('id', id).eq('organization_id', access.organizationId).maybeSingle()
  if (!data) return { status: 404, body: { error: 'Cliente não encontrado.' } }
  return { status: 200, body: { cliente: data } }
}

export async function handlePatchCliente(
  service: SupabaseLike,
  access: ClienteAccess,
  id: string,
  patch: ClientePatchInput,
): Promise<HandlerResult> {
  if (access.kind === 'unauthenticated') return { status: 401, body: { error: 'Não autenticado.' } }
  if (access.kind === 'forbidden') return { status: 403, body: { error: 'Acesso negado.', reason: access.reason } }

  if (patch.nome !== undefined && !patch.nome.trim()) {
    return { status: 400, body: { error: ERR_VALIDATION.nome, field: 'nome' } }
  }
  if (patch.email !== undefined && patch.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patch.email.trim())) {
    return { status: 400, body: { error: ERR_VALIDATION.email, field: 'email' } }
  }
  if (patch.status !== undefined) {
    const allowed: ClienteStatus[] = ['ativo', 'inativo', 'arquivado']
    if (!allowed.includes(patch.status)) return { status: 400, body: { error: ERR_VALIDATION.status, field: 'status' } }
    // Mudança de status é privilégio de admin/lawyer. Assistant NÃO muda.
    if (access.role === 'assistant') return { status: 403, body: { error: 'Assistente não pode alterar status do cliente.' } }
  }
  if (patch.dataNascimento !== undefined && patch.dataNascimento.trim() !== '' && !validateDataNascimento(patch.dataNascimento.trim()).ok) {
    return { status: 400, body: { error: ERR_VALIDATION.data_nascimento, field: 'data_nascimento' } }
  }
  // Inativação exige motivo tipo + texto 1-20 chars (regra Franco 10/12/2026).
  if (patch.status === 'inativo') {
    if (!patch.motivoInativacaoTipo || !isMotivoInativacaoTipo(patch.motivoInativacaoTipo)) {
      return { status: 400, body: { error: ERR_VALIDATION.motivo_inativacao_tipo, field: 'motivo_inativacao_tipo' } }
    }
    const texto = (patch.motivoInativacaoTexto ?? '').trim()
    if (texto.length < 1 || texto.length > 20) {
      return { status: 400, body: { error: ERR_VALIDATION.motivo_inativacao_texto, field: 'motivo_inativacao_texto' } }
    }
  }

  const svcTyped = service as never as {
    from: (t: string) => {
      select: (c: string) => {
        eq: (k: string, v: string) => {
          eq: (k: string, v: string) => {
            maybeSingle: () => Promise<{ data: { id: string; tipo_pessoa: TipoPessoa } | null }>
            not?: (k: string, op: string, v: string[] | string) => Promise<{ data: unknown[] | null; count?: number | null }>
          }
        }
      }
      update: (row: Record<string, unknown>) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { select: (c: string) => { single: () => Promise<{ data: ClienteRow | null; error: unknown }> } } } }
    }
  }

  const existing = await svcTyped.from('clients').select('id, tipo_pessoa').eq('id', id).eq('organization_id', access.organizationId).maybeSingle()
  if (!existing.data) return { status: 404, body: { error: 'Cliente não encontrado.' } }

  // Bloqueio: não pode inativar cliente com demanda ainda em curso (status != finalized/canceled).
  if (patch.status === 'inativo') {
    const svcDemands = service as never as {
      from: (t: string) => { select: (c: string, opts?: { count?: 'exact'; head?: boolean }) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { not: (k: string, op: string, v: string) => Promise<{ count: number | null; error: unknown }> } } } }
    }
    const { count } = await svcDemands.from('demands')
      .select('id', { count: 'exact', head: true })
      .eq('cliente_id', id)
      .eq('organization_id', access.organizationId)
      .not('status', 'in', `(${STATUS_DEMANDA_FECHADA.join(',')})`)
    if ((count ?? 0) > 0) {
      return { status: 409, body: { error: 'Cliente possui demandas em curso. Finalize ou cancele as demandas antes de inativar.', hasOpenDemands: true, openDemandsCount: count } }
    }
  }

  const updateRow: Record<string, unknown> = { updated_by: access.userId }
  if (patch.nome !== undefined) updateRow.nome = patch.nome.trim()
  if (patch.email !== undefined) updateRow.email = patch.email.trim() || null
  if (patch.telefone !== undefined) updateRow.telefone = patch.telefone.trim() || null
  if (patch.enderecoCompleto !== undefined) updateRow.endereco_completo = patch.enderecoCompleto.trim() || null
  if (patch.notasInternas !== undefined) updateRow.notas_internas = patch.notasInternas.trim() || null
  if (patch.status !== undefined) updateRow.status = patch.status
  // Data de nascimento: só PF pode ter valor; PJ força null mesmo se o cliente mandar.
  if (patch.dataNascimento !== undefined) {
    const raw = patch.dataNascimento.trim()
    updateRow.data_nascimento = existing.data.tipo_pessoa === 'PF' && raw ? raw : null
  }
  // Motivo da inativação: grava quando status passa pra inativo; preserva histórico ao reativar.
  if (patch.status === 'inativo') {
    updateRow.motivo_inativacao_tipo  = patch.motivoInativacaoTipo
    updateRow.motivo_inativacao_texto = (patch.motivoInativacaoTexto ?? '').trim()
    updateRow.inativado_em  = new Date().toISOString()
    updateRow.inativado_por = access.userId
  }

  const { data, error } = await svcTyped.from('clients').update(updateRow).eq('id', id).eq('organization_id', access.organizationId).select('*').single()
  if (error) return { status: 500, body: { error: 'Erro inesperado ao atualizar cliente.' } }
  return { status: 200, body: { cliente: data } }
}

export async function handleReport(
  service: SupabaseLike,
  access: ClienteAccess,
  clienteId: string,
): Promise<HandlerResult> {
  if (access.kind === 'unauthenticated') return { status: 401, body: { error: 'Não autenticado.' } }
  if (access.kind === 'forbidden') return { status: 403, body: { error: 'Acesso negado.', reason: access.reason } }

  const svcTyped = service as never as {
    from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { eq: (k: string, v: string) => { order: (c: string, o?: { ascending: boolean }) => Promise<{ data: { status: string; created_at: string }[] | null }> } } } }
  }

  const { data } = await svcTyped.from('demands')
    .select('status, created_at')
    .eq('cliente_id', clienteId)
    .eq('organization_id', access.organizationId)
    .order('created_at', { ascending: false })

  const rows = data ?? []
  const porStatus: Record<string, number> = {}
  for (const r of rows) porStatus[r.status] = (porStatus[r.status] ?? 0) + 1
  const ultimaAtividade = rows.reduce<string | null>((acc, r) => (acc === null || r.created_at > acc) ? r.created_at : acc, null)

  const porMes: Record<string, number> = {}
  for (const r of rows) {
    const d = new Date(r.created_at)
    if (Number.isNaN(d.getTime())) continue
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
    porMes[key] = (porMes[key] ?? 0) + 1
  }

  return { status: 200, body: { total: rows.length, porStatus, ultimaAtividade, porMes } }
}

export async function listClientes(
  service: SupabaseLike,
  organizationId: string,
  filters: ClienteFilters,
): Promise<{ rows: ClienteRow[]; total: number }> {
  const q = listClientesQueryFromFilters(filters)
  let query = service.from('clients')
    .select('*', { count: 'exact' })
    .eq('organization_id', organizationId)
    .in('status', q.status)
  if (q.tipo) query = query.eq('tipo_pessoa', q.tipo)
  if (q.cpfPrefix) query = query.ilike('cpf_ou_cnpj', `${q.cpfPrefix}%`)
  if (q.nomePrefix) query = query.ilike('nome_normalized', `%${q.nomePrefix}%`)
  const { data, count } = await query.range(q.offset, q.offset + q.limit - 1).order('nome', { ascending: true })
  return { rows: data ?? [], total: count ?? 0 }
}
