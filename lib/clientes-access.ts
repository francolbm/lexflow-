// Resolve o ClienteAccess a partir da sessão Supabase. Isolado em server-only
// pra manter lib/clientes.ts puro e testável sem mockar supabase/server.

import { createClient, createServiceClient } from '@/lib/supabase/server'
import type { ClienteAccess } from './clientes'

export async function resolveClienteAccess(): Promise<ClienteAccess> {
  const { data: { user } } = await createClient().auth.getUser()
  if (!user) return { kind: 'unauthenticated' }

  const service = createServiceClient()

  // Trava jurista_treinador antes de qualquer coisa — PRD diz 403.
  const { data: profile } = await service.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role === 'jurista_treinador') return { kind: 'forbidden', reason: 'jurista_treinador' }

  const { data: m } = await service.from('organization_members')
    .select('organization_id, role, status')
    .eq('user_id', user.id).eq('status', 'active')
    .order('created_at').limit(1).maybeSingle()
  if (!m) return { kind: 'forbidden', reason: 'no_org' }

  // Role entra no access pra handlers decidirem permissões por operação
  // (ex.: assistant pode GET pra ClientPicker mas não POST/PATCH — regra 10/12/2026).
  return {
    kind: 'operator',
    organizationId: m.organization_id as string,
    userId: user.id,
    role: (m.role ?? undefined) as 'admin' | 'lawyer' | 'assistant' | undefined,
  }
}
