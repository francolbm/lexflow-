import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { VerticalBars } from './VerticalBars'

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('VerticalBars', () => {
  it('renderiza N barras com altura proporcional ao maior valor', () => {
    const html = renderToStaticMarkup(
      <VerticalBars data={[{ label: 'd1', value: 10 }, { label: 'd2', value: 20 }, { label: 'd3', value: 5 }]} valueLabel={(v) => `R$ ${v}`} />
    )
    const bars = html.match(/data-bar-value="\d+"/g) || []
    expect(bars).toHaveLength(3)
    // maior valor = 20 → 100% ; menor = 5 → 25%
    expect(html).toMatch(/height:\s*100%/)
    expect(html).toMatch(/height:\s*25%/)
  })

  it('tooltip label usa formatter valueLabel', () => {
    const html = renderToStaticMarkup(
      <VerticalBars data={[{ label: '2026-12-01', value: 5000 }]} valueLabel={(v) => `R$ ${(v / 100).toFixed(2)}`} />
    )
    expect(html).toContain('title="2026-12-01: R$ 50.00"')
  })

  it('array vazio renderiza mensagem configurável', () => {
    const html = renderToStaticMarkup(
      <VerticalBars data={[]} valueLabel={(v) => String(v)} emptyMessage="nada aqui" />
    )
    expect(html).toContain('data-vertical-bars-empty')
    expect(text(html)).toContain('nada aqui')
  })

  it('barra com valor zero usa cor neutra, não da série', () => {
    const html = renderToStaticMarkup(
      <VerticalBars data={[{ label: 'd1', value: 0 }, { label: 'd2', value: 10 }]} valueLabel={(v) => String(v)} color="#d4af37" />
    )
    // a barra de valor 0 não deve ter o dourado como background
    expect(html).toMatch(/data-bar-value="0"[^>]*background-color:\s*#ffffff10/i)
  })
})
