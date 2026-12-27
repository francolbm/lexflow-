import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getDemandUsage } from '@/lib/quota'
import type { PlanCode } from '@/lib/types'
import { OrgsGrid, type OrgRow } from '@/components/admin/escritorio/OrgsGrid'

export default async function EscritoriosPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (!profile || (profile.role !== 'operador' && profile.role !== 'admin')) redirect(profile?.role === 'jurista_treinador' ? '/admin' : '/dashboard')

  const { data: orgs } = await supabase
    .from('organizations')
    .select('*, profiles!organizations_owner_user_id_fkey(full_name, email), organization_members(count), subscriptions(plan_code, status, demands_used, demands_limit)')
    .order('created_at', { ascending: false })

  const allOrgs = orgs || []
  const usage = new Map(await Promise.all(allOrgs.map(async (o: any) =>
    [o.id, await getDemandUsage(supabase, o.id)] as const)))

  const { data: enderecos } = await supabase
    .from('endereco')
    .select('*')
    .in('organization_id', allOrgs.map(o => o.id))

  const rows: OrgRow[] = allOrgs.map((org: any) => {
    const owner = org.profiles
    const sub = Array.isArray(org.subscriptions) ? org.subscriptions[0] : org.subscriptions
    const membersCount = org.organization_members?.[0]?.count ?? 0
    const endereco = enderecos?.find(e => e.organization_id === org.id)
    const u = usage.get(org.id)
    return {
      id: org.id,
      name: org.name,
      slug: org.slug,
      created_at: org.created_at,
      owner_name: owner?.full_name ?? null,
      owner_email: owner?.email ?? null,
      sub_plan: (sub?.plan_code as PlanCode) ?? null,
      sub_status: sub?.status ?? null,
      members_count: membersCount,
      cnpj: endereco?.cnpj ?? null,
      razao_social: endereco?.razao_social ?? null,
      full_address: endereco?.full_address ?? null,
      usage_used: u?.used ?? null,
      usage_quota: u?.quota ?? null,
      usage_percent: u?.percent ?? null,
      usage_warn: u?.warn ?? false,
      usage_resets_at: u?.resetsAt ?? null,
    }
  })

  return (
    <div className='px-4 sm:px-6 lg:px-8 py-8' style={{ minHeight: '100vh', backgroundColor: '#060f1e' }}>
      <div className='mb-6'>
        <h1 className='text-2xl font-bold text-white'>Escritórios</h1>
        <p className='text-gray-400 mt-1'>{allOrgs.length} escritório{allOrgs.length !== 1 ? 's' : ''} cadastrado{allOrgs.length !== 1 ? 's' : ''}</p>
      </div>
      <OrgsGrid rows={rows} />
    </div>
  )
}
