'use client'

import { useRouter } from 'next/navigation'
import { ClientForm } from '@/components/clientes/ClientForm'
import type { ClienteInput } from '@/lib/clientes'

export function NovoClienteClient() {
  const router = useRouter()

  const onSubmit = async (input: ClienteInput): Promise<{ ok: boolean; error?: string }> => {
    const res = await fetch('/api/clientes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) return { ok: false, error: body.error ?? 'Não foi possível criar.' }
    router.push(`/clientes/${body.id}`)
    return { ok: true }
  }

  return <ClientForm onSubmit={onSubmit} onCancel={() => router.push('/clientes')} submitLabel='Criar cliente' />
}
