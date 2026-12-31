import Link from 'next/link'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { NO_OAB_CREATE } from '@/lib/demand-flow'

interface Props {
  /** true = dono/advogado sem OAB no perfil (oabBlocksCreate): botão desabilitado com a explicação no tooltip */
  blocked: boolean
  className?: string
  /** classe do link (ex.: "block" no CTA de celular) */
  linkClassName?: string
  children: ReactNode
}

/** Botão "Nova Solicitação". Sem OAB vira um botão desabilitado; a rota POST /api/demandas recusa do mesmo jeito. */
export function NovaDemandaButton({ blocked, className, linkClassName, children }: Props) {
  if (!blocked) {
    return (
      <Link href="/demandas/nova" className={linkClassName}>
        <Button className={className}>{children}</Button>
      </Link>
    )
  }
  // O botão desabilitado não recebe o mouse: o tooltip custom fica no span que o envolve.
  // Mantém title como fallback (acessibilidade + leitor de tela).
  return (
    <span
      title={NO_OAB_CREATE}
      className={['group relative inline-block cursor-not-allowed', linkClassName].filter(Boolean).join(' ')}
      data-oab-blocked
    >
      <Button className={className} disabled aria-disabled="true" style={{ pointerEvents: 'none' }}>{children}</Button>
      <span
        role="tooltip"
        className="pointer-events-none absolute left-1/2 top-full z-50 mt-2 w-max max-w-xs -translate-x-1/2 rounded-md border border-yellow-500/30 bg-[#0a192f] px-3 py-2 text-xs text-gray-100 opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
      >
        {NO_OAB_CREATE}
      </span>
    </span>
  )
}
