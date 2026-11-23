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
      <a href={`/api/demands/${demandId}/download-final`} className={`${base} gold-btn`} data-final-download="enabled">
        <Download className="h-4 w-4" /> Baixar Versão Final
      </a>
    )
  }
  return (
    <button type="button" disabled aria-disabled="true" title="Disponível após o Checkpoint de Assinatura"
      className={`${base} bg-white/5 text-gray-500 border border-white/10 cursor-not-allowed`} data-final-download="disabled">
      <Download className="h-4 w-4" /> Baixar Versão Final
    </button>
  )
}
