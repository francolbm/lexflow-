import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { DraftPreview } from './DraftPreview'
import { AdjustmentBanner } from './AdjustmentBanner'
import { ConfirmRedoDialog, REDO_CONFIRM_TEXT } from './ConfirmRedoDialog'
import { buildVersions, type DeliveryRow } from '@/lib/draft-versions'

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ')

const row = (n: number, over: Partial<DeliveryRow> = {}): DeliveryRow => ({
  id: `d${n}`, version_no: n, created_at: `2026-11-23T1${n}:30:00Z`, notes: 'Rascunho gerado por IA', generated_by_ai: true,
  delivery_files: [{ id: `f${n}`, original_name: `rascunho-ia-v${n}.txt` }], profiles: { full_name: 'Ana' }, ...over,
})

const versions = buildVersions(
  [row(1), row(2), row(3), row(4, { notes: 'Ajuste aplicado por IA' }), row(5)],
  { d5: 'CONTEÚDO DA VERSÃO CINCO', d4: 'CONTEÚDO DA VERSÃO QUATRO' }, ['Corrigir o valor da causa para R$ 18.500,00'],
)

describe('DraftPreview', () => {
  const html = renderToStaticMarkup(<DraftPreview versions={versions} />)
  const t = text(html)

  it('chip dourado "VERSÃO 5" e selo ATUAL na versão mais recente', () => {
    expect(html).toContain('data-version-chip'); expect(t).toContain('VERSÃO 5')
    expect(html).toContain('data-current-badge'); expect(html).not.toContain('data-old-badge')
    expect(html).toMatch(/data-version-chip[^>]*background-color:\s*#d4af37|#d4af37[^>]*data-version-chip/)
  })
  it('mostra o conteúdo da versão atual com rolagem interna', () => {
    expect(t).toContain('CONTEÚDO DA VERSÃO CINCO'); expect(html).toMatch(/data-preview-text/); expect(html).toContain('overflow-y-auto')
  })
  it('lista lateral v1..v5 com data/hora e origem; só a v5 como "atual"', () => {
    for (const n of [1, 2, 3, 4, 5]) expect(html).toContain(`data-version-item="${n}"`)
    expect(t).toContain('Ajuste aplicado pela IA'); expect(t).toContain('Gerada pela IA')
    expect(t).toMatch(/\d{2}\/\d{2}\/\d{4}.{0,3}\d{2}:\d{2}/)
    expect((html.match(/>atual</g) || []).length).toBe(1)
  })
  it('botão de download .txt da versão exibida, apontando para a rota protegida', () => {
    expect(html).toContain('data-download-version'); expect(html).toContain('href="/api/demandas/arquivo/f5"'); expect(t).toContain('Baixar .txt')
  })
  it('sem pedido de ajuste na v5; mostra o pedido ao lado da versão de ajuste (v4)', () => {
    expect(html).not.toContain('data-adjustment-request')
    const only4 = renderToStaticMarkup(<DraftPreview versions={versions.filter((v) => v.versionNo === 4)} />)
    expect(text(only4)).toContain('Pedido de ajuste do revisor'); expect(text(only4)).toContain('Corrigir o valor da causa para R$ 18.500,00')
  })
  it('aviso de item do pedido ausente: só na versão que tem a pendência', () => {
    const v = buildVersions([row(1), row(2, { notes: 'Ajuste aplicado por IA' })], {}, ['pedido'], { d2: ['R$ 38.500,00', '5,2%'] })
    const h = renderToStaticMarkup(<DraftPreview versions={v} />)
    expect(h).toContain('data-missing-requested'); expect(h).toContain('role="alert"')
    expect(text(h)).toContain('Citado no seu pedido e não encontrado na versão 2')
    expect(text(h)).toContain('R$ 38.500,00; 5,2%'); expect(text(h)).toContain('Confira antes de aprovar.')
    expect(html).not.toContain('data-missing-requested')
  })
  it('fallback sem prévia (PDF/DOCX ou texto não carregado): avisa e oferece o download', () => {
    const pdf = buildVersions([row(1, { delivery_files: [{ id: 'fp', original_name: 'peca.pdf' }] })], {})
    const h = renderToStaticMarkup(<DraftPreview versions={pdf} />)
    expect(h).toContain('data-no-preview'); expect(text(h)).toContain('Prévia indisponível para este formato'); expect(text(h)).toContain('Baixar arquivo')
    const old = renderToStaticMarkup(<DraftPreview versions={buildVersions([row(1)], {})} />)
    expect(text(old)).toContain('Prévia não carregada para esta versão antiga')
  })
  it('sem nenhuma versão: estado vazio visual', () => {
    const h = renderToStaticMarkup(<DraftPreview versions={[]} />)
    expect(h).toContain('data-draft-preview="empty"'); expect(text(h)).toContain('Ainda não há rascunho')
    expect(h).not.toContain('data-version-chip')
  })
})

describe('textos novos', () => {
  it('faixa verde após a regeração do ajuste', () => {
    const h = renderToStaticMarkup(<AdjustmentBanner versionNo={4} demandId="d1" />)
    expect(h).toContain('data-adjustment-banner'); expect(h).toContain('border-green-500')
    expect(text(h)).toContain('Ajuste aplicado: a IA gerou a v4 e a demanda voltou para Em Supervisão.')
  })
  it('modal do "Refazer do zero" com o texto aprovado e botões', () => {
    const h = renderToStaticMarkup(<ConfirmRedoDialog open onConfirm={() => {}} onCancel={() => {}} />)
    expect(text(h)).toContain('Esta ação vai descartar os ajustes solicitados anteriormente e gerar uma nova peça usando apenas o briefing original. Deseja continuar?')
    expect(REDO_CONFIRM_TEXT).toContain('apenas o briefing original')
    expect(h).toContain('data-redo-confirm'); expect(h).toContain('data-redo-cancel'); expect(h).toContain('role="dialog"')
  })
  it('modal fechado não renderiza nada', () => {
    expect(renderToStaticMarkup(<ConfirmRedoDialog open={false} onConfirm={() => {}} onCancel={() => {}} />)).toBe('')
  })
})
