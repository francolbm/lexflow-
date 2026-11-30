import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { TrainerFeedbackPanel } from './TrainerFeedbackPanel'

const DEMAND = '00000000-0000-0000-0000-000000000001'
const DELIVERY = '00000000-0000-0000-0000-000000000002'

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

describe('TrainerFeedbackPanel', () => {
  it('renderiza título, versão e as 3 opções de veredito como segmented control', () => {
    const html = renderToStaticMarkup(
      <TrainerFeedbackPanel demandId={DEMAND} delivery={{ id: DELIVERY, version_no: 2 }} />,
    )
    const t = text(html)
    expect(t).toContain('Parecer do Jurista Treinador')
    expect(t).toContain('v2')
    expect(t).toContain('Aprovado')
    expect(t).toContain('Ajustar')
    expect(t).toContain('Rejeitar')
    expect(t).toContain('Parecer')
    expect(t).toContain('Registrar parecer')
  })

  it('tem 3 botões com role=radio para veredito', () => {
    const html = renderToStaticMarkup(
      <TrainerFeedbackPanel demandId={DEMAND} delivery={{ id: DELIVERY, version_no: 1 }} />,
    )
    const radios = html.match(/role="radio"/g) ?? []
    expect(radios).toHaveLength(3)
  })

  it('botão de registrar nasce habilitado (validação de texto vazio é feita no submit)', () => {
    const html = renderToStaticMarkup(
      <TrainerFeedbackPanel demandId={DEMAND} delivery={{ id: DELIVERY, version_no: 1 }} />,
    )
    const btn = html.match(/<button[^>]*type="submit"[^>]*>[^<]*Registrar parecer/)?.[0] ?? ''
    expect(btn).not.toMatch(/\bdisabled(=""|\s|>)/)
  })

  it('textarea tem placeholder guiando o jurista', () => {
    const html = renderToStaticMarkup(
      <TrainerFeedbackPanel demandId={DEMAND} delivery={{ id: DELIVERY, version_no: 1 }} />,
    )
    expect(html).toContain('Fundamentação, estilo, hermenêutica')
  })
})
