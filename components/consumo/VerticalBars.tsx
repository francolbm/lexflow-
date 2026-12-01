// Gráfico de barras verticais CSS puro. Sem lib de gráficos.
// Uso: VerticalBars com dados { day/month, value }. Altura proporcional ao maior
// valor da série. Tooltip no hover via title (acessível sem JS).

interface VerticalBarsProps {
  data: { label: string; value: number }[]
  valueLabel: (v: number) => string
  color?: string
  emptyMessage?: string
  heightPx?: number
}

export function VerticalBars({ data, valueLabel, color = '#d4af37', emptyMessage = 'Sem dados no período', heightPx = 160 }: VerticalBarsProps) {
  if (data.length === 0) {
    return (
      <div data-vertical-bars-empty className="flex items-center justify-center text-gray-500 text-sm" style={{ height: heightPx }}>
        {emptyMessage}
      </div>
    )
  }
  const max = Math.max(...data.map((d) => d.value), 1)
  return (
    <div data-vertical-bars className="flex items-end gap-1" style={{ height: heightPx }}>
      {data.map((d, i) => {
        const pct = Math.round((d.value / max) * 100)
        const h = Math.max(2, pct) // mantém barra visível mesmo quando zero
        return (
          <div
            key={i}
            data-bar
            data-bar-value={d.value}
            title={`${d.label}: ${valueLabel(d.value)}`}
            className="flex-1 rounded-t transition-all hover:opacity-80"
            style={{ height: `${h}%`, backgroundColor: d.value === 0 ? '#ffffff10' : color, minWidth: 4 }}
          />
        )
      })}
    </div>
  )
}
