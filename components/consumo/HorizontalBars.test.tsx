import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { HorizontalBars } from './HorizontalBars'

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('HorizontalBars', () => {
  it('ordena do maior percent para o menor', () => {
    const html = renderToStaticMarkup(
      <HorizontalBars rows={[
        { label: 'A', value: 10, percent: 10 },
        { label: 'B', value: 70, percent: 70 },
        { label: 'C', value: 20, percent: 20 },
      ]} />
    )
    const idxB = html.indexOf('>B<')
    const idxC = html.indexOf('>C<')
    const idxA = html.indexOf('>A<')
    expect(idxB).toBeLessThan(idxC)
    expect(idxC).toBeLessThan(idxA)
  })

  it('mostra display quando presente, senão label cru', () => {
    const html = renderToStaticMarkup(
      <HorizontalBars rows={[
        { label: 'org-1', display: 'Escritório Alfa', value: 1, percent: 50 },
        { label: 'raw', value: 1, percent: 50 },
      ]} />
    )
    const t = text(html)
    expect(t).toContain('Escritório Alfa')
    expect(t).toContain('raw')
    expect(t).not.toContain('org-1')
  })

  it('renderiza valueText quando passado', () => {
    const html = renderToStaticMarkup(
      <HorizontalBars rows={[{ label: 'X', value: 1230, percent: 100, valueText: 'R$ 12,30' }]} />
    )
    expect(text(html)).toContain('R$ 12,30')
  })

  it('array vazio renderiza emptyMessage', () => {
    const html = renderToStaticMarkup(<HorizontalBars rows={[]} />)
    expect(html).toContain('data-horizontal-bars-empty')
    expect(text(html)).toContain('Sem dados no período')
  })
})
