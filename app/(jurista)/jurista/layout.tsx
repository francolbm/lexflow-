import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isLegalTrainer } from '@/lib/types'

export const dynamic = 'force-dynamic'

export default async function JuristaLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!profile || !isLegalTrainer(profile.role)) redirect('/')

  const linkStyle = { color: '#e6edf5', textDecoration: 'none', padding: '8px 12px', borderRadius: 6 }

  return (
    <div style={{ minHeight: '100vh', background: '#060f1e', color: '#e6edf5' }}>
      <header style={{ background: '#0d1f38', borderBottom: '1px solid #d4af37', padding: '14px 24px', display: 'flex', alignItems: 'center', gap: 24 }}>
        <h1 style={{ color: '#d4af37', fontSize: 18, fontWeight: 600, margin: 0 }}>Painel do Jurista Treinador</h1>
        <nav style={{ display: 'flex', gap: 8 }}>
          <Link href="/jurista/lacunas" style={linkStyle}>Lacunas</Link>
          <Link href="/jurista/historico" style={linkStyle}>Histórico</Link>
        </nav>
      </header>
      <main style={{ padding: 24 }}>{children}</main>
    </div>
  )
}
