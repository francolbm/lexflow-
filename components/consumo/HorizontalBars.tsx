// Breakdown horizontal, mesmo padrão visual do /admin/metricas (barra com label
// de valor à direita). Ordenada do maior para o menor; se o chamador já passar
// ordenada, mantém a ordem recebida.

interface Row {
  label: string
  display?: string
  value: number
  percent: number
  valueText?: string // ex: "R$ 12,34" ou "1.230 tokens"
}

interface HorizontalBarsProps {
  rows: Row[]
  color?: string
  emptyMessage?: string
}

export function HorizontalBars({ rows, color = '#d4af37', emptyMessage = 'Sem dados no período' }: HorizontalBarsProps) {
  if (rows.length === 0) {
    return <p data-horizontal-bars-empty className="text-gray-500 text-sm">{emptyMessage}</p>
  }
  // Ordena uma cópia; não altera o array do chamador.
  const sorted = [...rows].sort((a, b) => b.percent - a.percent)
  return (
    <div data-horizontal-bars className="space-y-3">
      {sorted.map((r, i) => (
        <div key={i} data-row>
          <div className="flex justify-between text-sm mb-1">
            <span className="text-gray-300 truncate">{r.display ?? r.label}</span>
            <span className="text-white font-medium ml-2 whitespace-nowrap">
              {r.valueText ?? r.value}
              <span className="text-gray-500 text-xs ml-2">({r.percent}%)</span>
            </span>
          </div>
          <div className="h-2 rounded-full" style={{ backgroundColor: '#ffffff10' }}>
            <div className="h-2 rounded-full transition-all" style={{ width: `${r.percent}%`, backgroundColor: color }} />
          </div>
        </div>
      ))}
    </div>
  )
}
