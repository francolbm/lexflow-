import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { resolveClienteAccess } from '@/lib/clientes-access'
import { handleGetCliente, handlePatchCliente, type ClientePatchInput, type ClienteStatus } from '@/lib/clientes'

export async function GET(_req: Request, ctx: { params: { id: string } }) {
  const access = await resolveClienteAccess()
  const service = createServiceClient() as never
  const { status, body } = await handleGetCliente(service, access, ctx.params.id)
  return NextResponse.json(body, { status })
}

export async function PATCH(req: Request, ctx: { params: { id: string } }) {
  const access = await resolveClienteAccess()

  // Carrega role da org quando access é operator (handler precisa dela pra barrar assistant mudando status)
  if (access.kind === 'operator' && !access.role) {
    const svc = createServiceClient()
    const { data: m } = await svc.from('organization_members')
      .select('role').eq('user_id', access.userId).eq('organization_id', access.organizationId).eq('status', 'active').maybeSingle()
    if (m?.role) access.role = m.role as 'admin' | 'lawyer' | 'assistant'
  }

  const body = (await req.json().catch(() => ({}))) as ClientePatchInput & { status?: ClienteStatus }
  const service = createServiceClient() as never
  const { status, body: resBody } = await handlePatchCliente(service, access, ctx.params.id, body)

  if (status === 200 && access.kind === 'operator') {
    const auditSvc = createServiceClient()
    const action = body.status !== undefined ? 'client_status_changed' : 'client_updated'
    await auditSvc.from('audit_logs').insert({
      action, entity: 'clients', entity_id: ctx.params.id,
      organization_id: access.organizationId, user_id: access.userId,
      new_data: body as unknown as Record<string, unknown>,
    }).then(() => {}, () => {})
  }

  return NextResponse.json(resBody, { status })
}
