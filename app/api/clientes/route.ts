import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { resolveClienteAccess } from '@/lib/clientes-access'
import { handleCreateCliente, handleListClientes, type ClienteFilters, type ClienteStatus, type TipoPessoa, type ClienteInput } from '@/lib/clientes'

function toInput(body: Record<string, unknown>): ClienteInput {
  return {
    tipoPessoa: body.tipoPessoa as TipoPessoa,
    nome: String(body.nome ?? ''),
    cpfOuCnpj: String(body.cpfOuCnpj ?? ''),
    email: body.email ? String(body.email) : undefined,
    telefone: body.telefone ? String(body.telefone) : undefined,
    enderecoCompleto: body.enderecoCompleto ? String(body.enderecoCompleto) : undefined,
    notasInternas: body.notasInternas ? String(body.notasInternas) : undefined,
  }
}

export async function POST(req: Request) {
  const access = await resolveClienteAccess()
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
  const service = createServiceClient() as never
  const { status, body: resBody } = await handleCreateCliente(service, access, toInput(body))
  if (status === 201 && access.kind === 'operator') {
    const auditSvc = createServiceClient()
    await auditSvc.from('audit_logs').insert({
      action: 'client_created', entity: 'clients',
      entity_id: (resBody as { id: string }).id,
      organization_id: access.organizationId,
      user_id: access.userId,
      new_data: { nome: String(body.nome ?? ''), tipo_pessoa: body.tipoPessoa },
    }).then(() => {}, () => {})
  }
  return NextResponse.json(resBody, { status })
}

export async function GET(req: Request) {
  const access = await resolveClienteAccess()
  const url = new URL(req.url)
  const filters: ClienteFilters = {
    status: (url.searchParams.get('status') as ClienteStatus | null) ?? undefined,
    tipo: (url.searchParams.get('tipo') as TipoPessoa | null) ?? undefined,
    busca: url.searchParams.get('busca') ?? undefined,
    page: url.searchParams.get('page') ? Number(url.searchParams.get('page')) : undefined,
    pageSize: url.searchParams.get('pageSize') ? Number(url.searchParams.get('pageSize')) : undefined,
  }
  const service = createServiceClient() as never
  const { status, body } = await handleListClientes(service, access, filters)
  return NextResponse.json(body, { status })
}
