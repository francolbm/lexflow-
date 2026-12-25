'use client'

import { useEffect, useState } from 'react'
import { Eye } from 'lucide-react'

export function VisitCounter() {
  const [count, setCount] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/landing/visit', { method: 'POST' })
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (!cancelled && data && typeof data.count === 'number') setCount(data.count)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  if (count === null) return null

  return (
    <div className="flex items-center justify-center gap-2 text-xs text-slate-500 py-4">
      <Eye className="h-3.5 w-3.5" />
      <span className="tabular-nums">{count.toLocaleString('pt-BR')} visitas</span>
    </div>
  )
}
