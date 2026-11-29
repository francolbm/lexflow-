import { AlertTriangle, ArrowLeft, Loader2 } from 'lucide-react'
import { formatIncompleteDraft, type IncompleteDraftPayload } from '@/lib/validation/incomplete-draft-view'

interface RawMarker { marker: string; line?: number }
interface Props {
  /** Markers do payload 422 incomplete_draft do /sign. */
  markers: RawMarker[]
  /** Fase D: handler que POSTa em /api/demands/[id]/return-to-review. Quando omitido, o botão não aparece. */
  onReturnToReview?: () => void | Promise<void>
  /** Estado "em trânsito" do botão (evita duplo clique). */
  returnBusy?: boolean
}

// Banner mostrado no Checkpoint de Assinatura quando /sign devolve 422 com error='incomplete_draft'.
// Molde do AdjustmentBanner (irmão na pasta), paleta vermelha. Pura função dos props: todo o parse
// e truncagem vive em lib/validation/incomplete-draft-view (testado à parte).
export function IncompleteDraftBanner({ markers, onReturnToReview, returnBusy }: Props) {
  if (!markers?.length) return null
  const view = formatIncompleteDraft({ markers } as IncompleteDraftPayload)

  return (
    <div
      role="alert"
      data-incomplete-draft-banner
      className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3"
    >
      <p className="flex items-start gap-2 text-red-200 text-sm font-semibold">
        <AlertTriangle className="h-4 w-4 mt-0.5 flex-shrink-0" />
        <span>Texto incompleto — assinatura bloqueada</span>
      </p>

      <p className="mt-2 text-red-100/90 text-sm">
        Encontramos {view.countLabel} na peça que {view.visible.length === 1 && view.overflow === 0 ? 'precisa' : 'precisam'} ser preenchida{view.visible.length === 1 && view.overflow === 0 ? '' : 's'} ou removida{view.visible.length === 1 && view.overflow === 0 ? '' : 's'} antes de assinar:
      </p>

      <ul className="mt-2 ml-5 list-disc space-y-1 text-red-100 text-sm">
        {view.visible.map((m, i) => (
          <li key={i} title={markers[i]?.marker || ''}>
            <code className="font-mono text-red-50/95">{m.text}</code>
            {m.line !== undefined && <span className="ml-2 text-red-200/70 text-xs">(linha {m.line})</span>}
          </li>
        ))}
        {view.overflow > 0 && <li className="list-none text-red-200/80 text-xs italic">{view.overflowLabel}</li>}
      </ul>

      <p className="mt-3 text-red-100/90 text-sm">
        Volte para a revisão para pedir ajuste à IA, ou edite o briefing anexando a fonte faltante (contrato, etc.) e refaça o pedido.
      </p>

      {onReturnToReview && (
        <button
          type="button"
          onClick={() => void onReturnToReview()}
          disabled={!!returnBusy}
          data-return-to-review
          className="mt-3 inline-flex items-center gap-2 rounded-md border border-red-400/50 bg-red-500/15 hover:bg-red-500/25 px-3 py-1.5 text-red-50 text-sm font-medium disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
        >
          {returnBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowLeft className="h-4 w-4" />}
          Voltar para revisão
        </button>
      )}
    </div>
  )
}
