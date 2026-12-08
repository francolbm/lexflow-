import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { requireOffice } from '@/lib/office'
import { validateIdentityPatch } from '@/lib/identidade-visual'

export async function PATCH(req: Request) {
  const access = await requireOffice('edit')
  if (access instanceof NextResponse) return access

  const body = await req.json().catch(() => null)
  const v = validateIdentityPatch(body)
  if (!v.ok) return NextResponse.json({ error: v.error, field: v.field }, { status: v.status })

  const service = createServiceClient()
  const { error } = await service.from('organizations').update(v.patch).eq('id', access.orgId)
  if (error) return NextResponse.json({ error: 'Não foi possível salvar.' }, { status: 500 })

  await service.from('audit_logs').insert({
    action: 'organization_visual_identity_updated',
    entity: 'organizations', entity_id: access.orgId,
    organization_id: access.orgId, user_id: access.userId,
    new_data: v.patch as unknown as Record<string, unknown>,
  }).then(() => {}, () => {})

  return NextResponse.json({ ok: true, ...v.patch })
}
