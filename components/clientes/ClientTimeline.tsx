import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { DemandStatusBadge } from '@/components/demandas/DemandStatusBadge'
import { formatDateBR } from '@/lib/br-format'
import type { DemandStatus } from '@/lib/types'

export interface DemandSummary {
  id: string
  title: string
  status: DemandStatus
  created_at: string
}

export function ClientTimeline({ demands }: { demands: DemandSummary[] }) {
  if (demands.length === 0) {
    return <div className='rounded-lg border border-white/10 p-6 text-center text-sm text-gray-400'>Nenhuma demanda vinculada a este cliente ainda.</div>
  }
  return (
    <ul className='divide-y divide-white/5 rounded-lg border border-white/10' data-client-timeline>
      {demands.map((d) => (
        <li key={d.id}>
          <Link href={`/demandas/${d.id}`} className='flex items-center justify-between px-4 py-3 hover:bg-white/5'>
            <div>
              <div className='text-sm text-white'>{d.title}</div>
              <div className='text-xs text-gray-400'>{formatDateBR(d.created_at)}</div>
            </div>
            <div className='flex items-center gap-3'>
              <DemandStatusBadge status={d.status} />
              <ChevronRight className='h-4 w-4 text-gray-500' />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}
