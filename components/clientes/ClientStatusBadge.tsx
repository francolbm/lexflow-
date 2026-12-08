import type { ClienteStatus } from '@/lib/clientes'

const STYLE: Record<ClienteStatus, { bg: string; fg: string; label: string }> = {
  ativo:     { bg: '#064e3b', fg: '#6ee7b7', label: 'Ativo' },
  inativo:   { bg: '#1f2937', fg: '#9ca3af', label: 'Inativo' },
  arquivado: { bg: '#3f1d1d', fg: '#fca5a5', label: 'Arquivado' },
}

export function ClientStatusBadge({ status }: { status: ClienteStatus }) {
  const s = STYLE[status]
  return (
    <span
      data-status-badge={status}
      className='inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium'
      style={{ backgroundColor: s.bg, color: s.fg }}
    >
      {s.label}
    </span>
  )
}
