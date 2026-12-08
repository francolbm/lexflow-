import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { resolveClienteAccess } from '@/lib/clientes-access'
import { handleReport } from '@/lib/clientes'

export async function GET(_req: Request, ctx: { params: { id: string } }) {
  const access = await resolveClienteAccess()
  const service = createServiceClient() as never
  const { status, body } = await handleReport(service, access, ctx.params.id)
  return NextResponse.json(body, { status })
}
