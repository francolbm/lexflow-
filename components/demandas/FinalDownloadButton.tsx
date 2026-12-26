import { Download } from 'lucide-react'

interface Props {
  demandId: string
  /** true só quando a demanda está Finalizada E assinada */
  enabled: boolean
}

// Camada 3 do cerco: o botão só vira link depois da assinatura. Antes disso fica desabilitado, com tooltip.
export function FinalDownloadButton({ demandId, enabled }: Props) {
  const base = 'inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold'
  if (enabled) {
    return (
      <div className="flex items-center gap-2">
        <a href={`/api/demands/${demandId}/download-final/docx`} className={`${base} gold-btn`} data-final-download-docx="enabled">
          <Download className="h-4 w-4" /> Baixar .docx (Final)
        </a>
        <a href={`/api/demands/${demandId}/download-final`}
          className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-2 text-xs text-gray-200 hover:bg-white/5"
          data-final-download="enabled">
          <Download className="h-3.5 w-3.5" /> .txt
        </a>
      </div>
    )
  }
  return (
    <button type="button" disabled aria-disabled="true" title="Disponível após o Checkpoint de Assinatura"
      className={`${base} bg-white/5 text-gray-500 border border-white/10 cursor-not-allowed`} data-final-download="disabled">
      <Download className="h-4 w-4" /> Baixar Versão Final
    </button>
  )
}
