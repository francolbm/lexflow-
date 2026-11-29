// Banner de UX (Fase C da Task #18): tradução humana do 422 incomplete_draft do /sign.
import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { IncompleteDraftBanner } from './IncompleteDraftBanner'

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim()

describe('IncompleteDraftBanner', () => {
  const mk = (marker: string, line?: number) => (line === undefined ? { marker } : { marker, line })

  it('mostra título, contagem no plural e lista cada marcador com a linha', () => {
    const h = renderToStaticMarkup(
      <IncompleteDraftBanner markers={[mk('[A COMPLETAR: contrato]', 12), mk('[Nome do Advogado]', 99), mk('[A COMPLETAR]', 102)]} />,
    )
    const t = text(h)
    expect(t).toContain('Texto incompleto — assinatura bloqueada')
    expect(t).toContain('3 lacunas')
    expect(t).toContain('[A COMPLETAR: contrato]')
    expect(t).toContain('(linha 12)')
    expect(t).toContain('[Nome do Advogado]')
    expect(t).toContain('(linha 99)')
    expect(t).toContain('[A COMPLETAR]')
    expect(t).toContain('(linha 102)')
  })

  it('singular quando há apenas uma lacuna', () => {
    const h = renderToStaticMarkup(<IncompleteDraftBanner markers={[mk('[A COMPLETAR]', 1)]} />)
    expect(text(h)).toContain('1 lacuna')
    expect(text(h)).not.toContain('1 lacunas')
  })

  it('sem linha: mostra o marcador sem "(linha ...)"', () => {
    const h = renderToStaticMarkup(<IncompleteDraftBanner markers={[mk('[Nome do Advogado]')]} />)
    expect(text(h)).toContain('[Nome do Advogado]')
    expect(text(h)).not.toContain('(linha')
  })

  it('trunca marcador longo (>80 chars) com ellipsis e mantém o original no title do <li>', () => {
    const longo = '[A COMPLETAR: ' + 'x'.repeat(200) + ']'
    const h = renderToStaticMarkup(<IncompleteDraftBanner markers={[mk(longo, 5)]} />)
    expect(h).toContain('title="' + longo + '"') // tooltip com texto completo
    expect(text(h)).toContain('…')
    expect(text(h)).not.toContain(longo) // o texto cru longo NÃO aparece no corpo
  })

  it('mais de 10 marcadores: mostra 10 e "… e mais N lacunas"', () => {
    const markers = Array.from({ length: 13 }, (_, i) => mk(`[A COMPLETAR ${i + 1}]`, i + 1))
    const h = renderToStaticMarkup(<IncompleteDraftBanner markers={markers} />)
    const t = text(h)
    expect(t).toContain('13 lacunas')
    expect(t).toContain('[A COMPLETAR 10]')
    expect(t).not.toContain('[A COMPLETAR 11]')
    expect(t).toContain('… e mais 3 lacunas')
  })

  it('orienta o advogado a voltar para a revisão e/ou corrigir o briefing (nunca automatiza)', () => {
    const h = renderToStaticMarkup(<IncompleteDraftBanner markers={[mk('[A COMPLETAR]', 1)]} />)
    const t = text(h)
    // Fase D: "Pedir ajuste à IA" só existe no painel do revisor em in_lawyer_review, não aqui no checkpoint.
    expect(t).not.toContain('Pedir ajuste à IA acima') // texto da Fase C, sem contexto no checkpoint
    expect(t.toLowerCase()).toContain('revisão')
    expect(t).toContain('briefing')
  })

  it('tem role=alert e marcador de dados para testes de integração', () => {
    const h = renderToStaticMarkup(<IncompleteDraftBanner markers={[mk('[A COMPLETAR]', 1)]} />)
    expect(h).toContain('role="alert"')
    expect(h).toContain('data-incomplete-draft-banner')
  })

  it('markers vazio: não renderiza nada (guard-rail: banner só existe pra listar lacunas)', () => {
    const h = renderToStaticMarkup(<IncompleteDraftBanner markers={[]} />)
    expect(h).toBe('')
  })

  // Fase D: botão "Voltar para revisão" aparece quando o SignatureCheckpoint passa o handler.
  it('sem onReturnToReview: NÃO renderiza o botão (compat com usos puramente informativos)', () => {
    const h = renderToStaticMarkup(<IncompleteDraftBanner markers={[mk('[A COMPLETAR]', 1)]} />)
    expect(h).not.toContain('data-return-to-review')
    expect(text(h)).not.toContain('Voltar para revisão')
  })

  it('com onReturnToReview: renderiza o botão "Voltar para revisão" com data-attr e habilitado', () => {
    const h = renderToStaticMarkup(
      <IncompleteDraftBanner markers={[mk('[A COMPLETAR]', 1)]} onReturnToReview={async () => {}} />,
    )
    expect(h).toContain('data-return-to-review')
    expect(text(h)).toContain('Voltar para revisão')
    expect(h).not.toMatch(/<button[^>]*data-return-to-review[^>]*disabled=""/)
  })

  it('com returnBusy=true: botão aparece DESABILITADO (evita duplo clique)', () => {
    const h = renderToStaticMarkup(
      <IncompleteDraftBanner markers={[mk('[A COMPLETAR]', 1)]} onReturnToReview={async () => {}} returnBusy />,
    )
    expect(h).toMatch(/<button[^>]*data-return-to-review[^>]*disabled=""|<button[^>]*disabled=""[^>]*data-return-to-review/)
  })
})
