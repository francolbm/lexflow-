import { FileText, Clock, CheckCircle2 } from 'lucide-react'
import { formatDateBR } from '@/lib/br-format'

interface ReportData {
  total: number
  porStatus: Record<string, number>
  ultimaAtividade: string | null
}

export function ClientReportKPIs({ data }: { data: ReportData }) {
  const finalizadas = data.porStatus['finalized'] ?? 0
  const emAndamento = data.total - finalizadas
  const cards = [
    { label: 'Total de demandas', value: data.total, icon: FileText, color: '#d4af37' },
    { label: 'Em andamento',     value: emAndamento,  icon: Clock,    color: '#3b82f6' },
    { label: 'Finalizadas',       value: finalizadas,  icon: CheckCircle2, color: '#10b981' },
    { label: 'Última atividade',  value: data.ultimaAtividade ? formatDateBR(data.ultimaAtividade) : '—', icon: Clock, color: '#9ca3af' },
  ]
  return (
    <div className='grid grid-cols-2 lg:grid-cols-4 gap-4' data-client-kpis>
      {cards.map((c) => (
        <div key={c.label} className='rounded-xl p-4' style={{ backgroundColor: '#112240' }}>
          <div className='flex items-start justify-between'>
            <div>
              <div className='text-xs text-gray-400'>{c.label}</div>
              <div className='mt-1 text-2xl font-bold text-white'>{c.value}</div>
            </div>
            <c.icon className='h-5 w-5' style={{ color: c.color }} />
          </div>
        </div>
      ))}
    </div>
  )
}
