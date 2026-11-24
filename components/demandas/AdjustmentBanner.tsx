import Link from 'next/link'
import { CheckCircle2 } from 'lucide-react'

interface Props { versionNo: number; demandId: string }

// Faixa mostrada depois que a IA regera a peça a pedido do revisor (a demanda volta para Em Supervisão).
export function AdjustmentBanner({ versionNo, demandId }: Props) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 mb-6" role="status" data-adjustment-banner>
      <p className="flex items-start gap-2 text-green-300 text-sm">
        <CheckCircle2 className="h-4 w-4 mt-0.5 flex-shrink-0" />
        <span>Ajuste aplicado: a IA gerou a v{versionNo} e a demanda voltou para Em Supervisão.</span>
      </p>
      <Link href={`/demandas/${demandId}`} className="text-green-200/80 hover:text-white text-xs underline flex-shrink-0">fechar</Link>
    </div>
  )
}
