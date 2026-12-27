import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }))

import { FinalDownloadButton } from './FinalDownloadButton'
import { SignatureCheckpoint } from './SignatureCheckpoint'
import { ReviewerPanel } from './ReviewerPanel'
import { OperatorPanel } from './OperatorPanel'
import { SIGNATURE_DECLARATION } from '@/lib/signature'

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ')

describe('download final (Camada 3 do cerco)', () => {
  it('antes da assinatura: botão desabilitado com tooltip, sem link', () => {
    const h = renderToStaticMarkup(<FinalDownloadButton demandId="d1" enabled={false} />)
    expect(h).toContain('data-final-download="disabled"'); expect(h).toContain('disabled=""')
    expect(h).toContain('Disponível após o Checkpoint de Assinatura'); expect(h).not.toContain('href=')
  })
  it('depois da assinatura: link para a rota protegida', () => {
    const h = renderToStaticMarkup(<FinalDownloadButton demandId="d1" enabled />)
    expect(h).toContain('href="/api/demands/d1/download-final"'); expect(h).toContain('Baixar .docx (Final)')
  })
})

describe('Checkpoint de Assinatura', () => {
  const h = renderToStaticMarkup(<SignatureCheckpoint demandId="d1" canSign versionNo={5} />)
  it('diz qual VERSÃO será assinada, mostra a barra de status e a declaração EXATA', () => {
    expect(h).toContain('data-signing-version'); expect(text(h)).toContain('Você está assinando a VERSÃO 5')
    expect(text(h)).toContain('OAB validada (stub)'); expect(text(h)).toContain('Declaração de revisão')
    expect(text(h)).toContain(SIGNATURE_DECLARATION)
  })
  it('"Assinar e Finalizar" nasce desabilitado (checkbox desmarcado)', () => {
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*data-sign-button|<button[^>]*data-sign-button[^>]*disabled=""/)
    expect(h).toContain('data-declaration-checkbox')
  })
  it('quem não é revisor vê o aviso e não pode marcar', () => {
    const r = renderToStaticMarkup(<SignatureCheckpoint demandId="d1" canSign={false} versionNo={null} />)
    expect(text(r)).toContain('Somente o Advogado Revisor pode assinar'); expect(r).toMatch(/data-declaration-checkbox/)
    expect(r).toMatch(/<input[^>]*disabled=""/)
  })
})

describe('painéis por papel', () => {
  it('revisor em revisão: Solicitar Ajustes e Aprovar para Assinatura habilitados', () => {
    const h = renderToStaticMarkup(<ReviewerPanel demandId="d1" status="in_lawyer_review" canReview versionNo={5} />)
    expect(text(h)).toContain('Solicitar Ajustes'); expect(text(h)).toContain('Aprovar para Assinatura')
    expect(text(h)).toContain('Você é o Revisor desta demanda. Leia a peça acima e decida: aprovar ou solicitar ajustes.')
    expect(h).not.toMatch(/<button[^>]*disabled=""[^>]*>[^<]*(<svg[^>]*>.*?<\/svg>)?\s*Aprovar/)
  })
  it('dono sem is_reviewer vê o painel, mas desabilitado, com o aviso', () => {
    const h = renderToStaticMarkup(<ReviewerPanel demandId="d1" status="in_lawyer_review" canReview={false} versionNo={5} />)
    expect(text(h)).toContain('Somente o Advogado Revisor'); expect((h.match(/disabled=""/g) || []).length).toBeGreaterThanOrEqual(2)
  })
  it('painel do revisor some fora da revisão e do checkpoint', () => {
    expect(renderToStaticMarkup(<ReviewerPanel demandId="d1" status="in_supervision" canReview versionNo={5} />)).toBe('')
  })
  it('assistente: Recebido -> Gerar Rascunho IA; Supervisão -> Encaminhar ao Revisor, ajustar e Auditor em breve', () => {
    expect(text(renderToStaticMarkup(<OperatorPanel demandId="d1" status="received" canOperate />))).toContain('Gerar Rascunho IA')
    const s = text(renderToStaticMarkup(<OperatorPanel demandId="d1" status="in_supervision" canOperate />))
    expect(s).toContain('Encaminhar ao Revisor'); expect(s).toContain('Ajustar rascunho'); expect(s).toContain('Resolver alertas do Auditor (em breve)')
    expect(s).toContain('Refazer do zero'); expect(s).not.toContain('Gerar novo rascunho IA')
  })
  it('em revisão do advogado o assistente só acompanha (sem botões de ação)', () => {
    const h = renderToStaticMarkup(<OperatorPanel demandId="d1" status="in_lawyer_review" canOperate />)
    expect(h).not.toContain('<button'); expect(text(h)).toContain('Advogado Revisor')
  })
  it('UX 1: o próprio revisor NÃO vê o painel "Supervisão da Peça" em revisão nem no checkpoint', () => {
    for (const st of ['in_lawyer_review', 'signature_checkpoint'] as const) {
      const h = renderToStaticMarkup(<OperatorPanel demandId="d1" status={st} canOperate isReviewer />)
      expect(h).toBe('')
    }
    expect(text(renderToStaticMarkup(<OperatorPanel demandId="d1" status="in_lawyer_review" canOperate isReviewer={false} />))).not.toBe('')
  })
  it('o revisor continua vendo a Supervisão nos status em que ele também opera (ex.: Em Supervisão)', () => {
    expect(text(renderToStaticMarkup(<OperatorPanel demandId="d1" status="in_supervision" canOperate isReviewer />))).toContain('Supervisão da Peça')
  })
})
