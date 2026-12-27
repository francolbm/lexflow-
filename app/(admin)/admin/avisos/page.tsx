import { redirect } from 'next/navigation'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { isPlatformStaff } from '@/lib/types'
import { Card, CardContent } from '@/components/ui/card'
import { NoticesAdminPanel, type NoticeRow } from '@/components/admin/notices/NoticesAdminPanel'

export const dynamic = 'force-dynamic'

export default async function AvisosAdminPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!isPlatformStaff(profile?.role)) redirect('/dashboard')

  const db = createServiceClient()
  const [noticesRes, readsRes, targetsRes] = await Promise.all([
    db.from('platform_notices').select('id, title, body, audience_type, active, created_at, archived_at').order('created_at', { ascending: false }).limit(100),
    db.from('platform_notice_reads').select('notice_id'),
    db.from('platform_notice_targets').select('notice_id, organization_id, user_id'),
  ])

  const notices = noticesRes.data || []
  const reads = readsRes.data || []
  const targets = targetsRes.data || []

  const readsByNotice = new Map<string, number>()
  for (const r of reads) readsByNotice.set(r.notice_id, (readsByNotice.get(r.notice_id) || 0) + 1)
  const targetsByNotice = new Map<string, number>()
  for (const t of targets) targetsByNotice.set(t.notice_id, (targetsByNotice.get(t.notice_id) || 0) + 1)

  const rows: NoticeRow[] = notices.map(n => ({
    id: n.id,
    title: n.title,
    body: n.body,
    audience_type: n.audience_type as NoticeRow['audience_type'],
    active: n.active,
    created_at: n.created_at,
    archived_at: n.archived_at,
    reads_count: readsByNotice.get(n.id) || 0,
    targets_count: targetsByNotice.get(n.id) || 0,
  }))

  return (
    <div className='px-4 sm:px-6 lg:px-8 py-8' style={{ minHeight: '100vh', backgroundColor: '#060f1e' }}>
      <div className='max-w-5xl mx-auto'>
        <div className='mb-6'>
          <h1 className='text-2xl font-bold text-white'>Avisos da plataforma</h1>
          <p className='text-gray-400 mt-1'>Aparecem como popup para os usuários até eles marcarem como lido.</p>
        </div>
        <Card className='border-0' style={{ backgroundColor: '#0d1f38' }}>
          <CardContent className='pt-5 pb-5'>
            <NoticesAdminPanel initialRows={rows} />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
