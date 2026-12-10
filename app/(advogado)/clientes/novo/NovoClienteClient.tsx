'use client'

import { useRouter } from 'next/navigation'
import { ClientForm } from '@/components/clientes/ClientForm'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import type { ClienteInput } from '@/lib/clientes'

type DuplicateBody = {
  duplicate: true
  cliente: { id: string; nome: string; status: 'ativo' | 'inativo' | 'arquivado'; tipo_pessoa: 'PF' | 'PJ' } | null
  error?: string
}

export function NovoClienteClient() {
  const router = useRouter()
  const confirm = useConfirm()

  const onSubmit = async (input: ClienteInput): Promise<{ ok: boolean; error?: string }> => {
    const res = await fetch('/api/clientes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) })
    const body = await res.json().catch(() => ({}))

    // CPF/CNPJ já existe na carteira: oferecer reativar/editar em vez de erro seco.
    if (res.status === 409 && (body as DuplicateBody).duplicate && (body as DuplicateBody).cliente) {
      const ex = (body as DuplicateBody).cliente!
      const isAtivo = ex.status === 'ativo'
      const sim = await confirm({
        title: isAtivo ? 'Cliente já está ativo' : 'Esse cliente já existiu na sua base, deseja reativá-lo agora?',
        message: isAtivo
          ? `${ex.nome} já consta na sua carteira. Deseja abrir pra editar?`
          : ex.nome,
        confirmLabel: isAtivo ? 'Abrir edição' : 'Reativar',
        tone: isAtivo ? 'default' : 'success',
      })
      if (!sim) return { ok: false, error: 'Criação cancelada. Cliente já existe.' }
      // Reativa (se precisar) e abre a tela de edição.
      if (ex.status !== 'ativo') {
        const r = await fetch(`/api/clientes/${ex.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'ativo' }),
        })
        if (!r.ok) {
          const b = await r.json().catch(() => ({}))
          return { ok: false, error: b.error ?? 'Não foi possível reativar o cliente.' }
        }
      }
      window.location.href = `/clientes/${ex.id}/editar`
      return { ok: true }
    }

    if (!res.ok) return { ok: false, error: body.error ?? 'Não foi possível criar.' }
    // Hard navigation em vez de router.push: Router Cache do Next 14 serve lista stale
    // mesmo com dynamic=force-dynamic no server, porque o cliente não re-busca o RSC payload.
    // window.location força reload completo e sempre vê o cliente recém-criado.
    window.location.href = '/clientes'
    return { ok: true }
  }

  return <ClientForm onSubmit={onSubmit} onCancel={() => router.push('/clientes')} submitLabel='Criar cliente' />
}
