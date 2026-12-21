import { createClient } from '@/lib/supabase/server'
import { isCanalLacunasFlagOn } from '@/lib/canal/flag'
import { HistoricoFilters } from '@/components/jurista/HistoricoFilters'
import { HistoricoList, type HistoricoItem } from '@/components/jurista/HistoricoList'

export const dynamic = 'force-dynamic'

interface DemandCtx {
  title: string | null
  area_of_law: string | null
  assigned_lawyer_id: string | null
}

type SP = Record<string, string | string[] | undefined>

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? ''
}

// Remove chars que quebram a sintaxe do .or() do PostgREST e escapa wildcards do ILIKE
function sanitizeLike(s: string): string {
  return s.replace(/[,()"]/g, ' ').replace(/[\\%_]/g, m => '\\' + m).trim()
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export default async function JuristaHistoricoPage({ searchParams }: { searchParams: SP }) {
  const area = one(searchParams.area)
  const q = one(searchParams.q).trim()
  const from = DATE_RE.test(one(searchParams.from)) ? one(searchParams.from) : ''
  const to = DATE_RE.test(one(searchParams.to)) ? one(searchParams.to) : ''
  const filtered = !!(area || q || from || to)

  let items: HistoricoItem[] = []
  if (isCanalLacunasFlagOn()) {
    const supabase = createClient()
    let query = supabase
      .from('trainer_gaps')
      .select(`
        id, demand_id, organization_id, reason, trecho_recusado, status, advogado_action,
        gap_contribution_id, trainer_response, trainer_response_at, resolved_at,
        retrieval_scores, created_at,
        demands!inner(title, area_of_law, assigned_lawyer_id)
      `)
      .eq('status', 'answered')
    if (area) query = query.eq('demands.area_of_law', area)
    const like = sanitizeLike(q)
    if (like) query = query.or(`trecho_recusado.ilike.%${like}%,trainer_response.ilike.%${like}%`)
    if (from) query = query.gte('resolved_at', `${from}T00:00:00.000Z`)
    if (to) query = query.lte('resolved_at', `${to}T23:59:59.999Z`)
    const { data, error } = await query.order('resolved_at', { ascending: false }).limit(100)
    if (error) console.error('[jurista/historico] query falhou:', error)

    // FK de assigned_lawyer_id vai pra auth.users: sem join inline, segunda query em profiles.
    type Row = Omit<HistoricoItem, 'demand' | 'lawyer_name'> & { demands: DemandCtx | DemandCtx[] | null }
    const rows = (data ?? []) as unknown as Row[]
    const ctxOf = (r: Row): DemandCtx | null => (Array.isArray(r.demands) ? r.demands[0] ?? null : r.demands)
    const lawyerIds = Array.from(new Set(rows.map(r => ctxOf(r)?.assigned_lawyer_id).filter((x): x is string => !!x)))
    const names: Record<string, string> = {}
    if (lawyerIds.length > 0) {
      const { data: profs, error: pErr } = await supabase.from('profiles').select('id, full_name').in('id', lawyerIds)
      if (pErr) console.error('[jurista/historico] profiles falhou:', pErr)
      for (const p of profs ?? []) names[p.id] = p.full_name
    }
    items = rows.map(r => {
      const { demands: _d, ...rest } = r
      const d = ctxOf(r)
      return {
        ...rest,
        demand: d ? { title: d.title, area_of_law: d.area_of_law } : null,
        lawyer_name: d?.assigned_lawyer_id ? names[d.assigned_lawyer_id] ?? null : null,
      }
    })
  }

  return (
    <div>
      <h2 style={{ color: '#d4af37', fontSize: 16, marginBottom: 16 }}>Histórico ({items.length})</h2>
      <HistoricoFilters initial={{ area, q, from, to }} />
      <HistoricoList items={items} filtered={filtered} />
    </div>
  )
}
