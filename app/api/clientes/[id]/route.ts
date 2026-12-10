import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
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
  // Assistant não edita cliente nem muda status (regra 10/12/2026 — toda alteração só por admin/lawyer).
  if (access.kind === 'operator' && access.role === 'assistant') {
    return NextResponse.json({ error: 'Assistente não pode editar clientes. Peça a um advogado ou administrador.' }, { status: 403 })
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

  // Lista e detalhe são Server Components cacheados; sem isto a mudança só reflete após F5.
  if (status === 200) {
    revalidatePath('/clientes')
    revalidatePath(`/clientes/${ctx.params.id}`)
  }
  return NextResponse.json(resBody, { status })
}
