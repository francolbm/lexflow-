import { createClient } from '@/lib/supabase/server'
import { isCanalLacunasFlagOn } from '@/lib/canal/flag'
import { GapQueue } from '@/components/jurista/GapQueue'
import type { TrainerGap } from '@/lib/types'

export const dynamic = 'force-dynamic'

export default async function JuristaLacunasPage() {
  let gaps: TrainerGap[] = []
  if (isCanalLacunasFlagOn()) {
    const supabase = createClient()
    const { data } = await supabase
      .from('trainer_gaps')
      .select('*')
      .eq('status', 'open')
      .order('created_at', { ascending: false })
    gaps = (data ?? []) as TrainerGap[]
  }

  return (
    <div>
      <h2 style={{ color: '#d4af37', fontSize: 16, marginBottom: 16 }}>Lacunas pendentes ({gaps.length})</h2>
      <GapQueue initialGaps={gaps} />
    </div>
  )
}
