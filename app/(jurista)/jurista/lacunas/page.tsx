import { createClient } from '@/lib/supabase/server'
import { isCanalLacunasFlagOn } from '@/lib/canal/flag'
import { GapQueue, type GapQueueItem } from '@/components/jurista/GapQueue'

export const dynamic = 'force-dynamic'

interface DemandCtx {
  title: string | null
  area_of_law: string | null
  facts: string | null
  assigned_lawyer_id: string | null
}

export default async function JuristaLacunasPage() {
  let gaps: GapQueueItem[] = []
  if (isCanalLacunasFlagOn()) {
    const supabase = createClient()
    const { data, error } = await supabase
      .from('trainer_gaps')
      .select(`
        id, demand_id, organization_id, reason, trecho_recusado, status, advogado_action,
        gap_contribution_id, trainer_response, trainer_response_at, resolved_at,
        retrieval_scores, created_at,
        demands(title, area_of_law, facts, assigned_lawyer_id)
      `)
      .eq('status', 'open')
      .order('created_at', { ascending: false })
    if (error) console.error('[jurista/lacunas] query falhou:', error)

    // FK de assigned_lawyer_id vai pra auth.users: sem join inline, segunda query em profiles.
    type Row = Omit<GapQueueItem, 'demand' | 'lawyer_name'> & { demands: DemandCtx | DemandCtx[] | null }
    const rows = (data ?? []) as unknown as Row[]
    const ctxOf = (r: Row): DemandCtx | null => (Array.isArray(r.demands) ? r.demands[0] ?? null : r.demands)
    const lawyerIds = Array.from(new Set(rows.map(r => ctxOf(r)?.assigned_lawyer_id).filter((x): x is string => !!x)))
    const names: Record<string, string> = {}
    if (lawyerIds.length > 0) {
      const { data: profs, error: pErr } = await supabase.from('profiles').select('id, full_name').in('id', lawyerIds)
      if (pErr) console.error('[jurista/lacunas] profiles falhou:', pErr)
      for (const p of profs ?? []) names[p.id] = p.full_name
    }
    gaps = rows.map(r => {
      const { demands: _d, ...rest } = r
      const d = ctxOf(r)
      return {
        ...rest,
        demand: d ? { title: d.title, area_of_law: d.area_of_law, facts_excerpt: (d.facts ?? '').slice(0, 200) } : null,
        lawyer_name: d?.assigned_lawyer_id ? names[d.assigned_lawyer_id] ?? null : null,
      }
    })
  }

  return (
    <div>
      <h2 style={{ color: '#d4af37', fontSize: 16, marginBottom: 16 }}>Lacunas pendentes ({gaps.length})</h2>
      <GapQueue initialGaps={gaps} />
    </div>
  )
}
