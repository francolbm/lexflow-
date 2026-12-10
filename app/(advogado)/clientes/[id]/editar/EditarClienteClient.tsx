'use client'

import { useRouter } from 'next/navigation'
import { ClientForm } from '@/components/clientes/ClientForm'
import type { ClienteInput, ClienteRow } from '@/lib/clientes'

interface Props { cliente: ClienteRow }

export function EditarClienteClient({ cliente }: Props) {
  const router = useRouter()

  const onSubmit = async (input: ClienteInput): Promise<{ ok: boolean; error?: string }> => {
    // Backend só aceita nome/email/telefone/endereco/notas/status/dataNascimento (ClientePatchInput).
    // tipo_pessoa e CPF/CNPJ são imutáveis por regra de domínio — nunca mandar.
    // dataNascimento só pra PF; se o cliente for PJ, mandar '' força null no backend.
    const patch = {
      nome: input.nome,
      email: input.email ?? '',
      telefone: input.telefone ?? '',
      enderecoCompleto: input.enderecoCompleto ?? '',
      notasInternas: input.notasInternas ?? '',
      dataNascimento: cliente.tipo_pessoa === 'PF' ? (input.dataNascimento ?? '') : '',
    }
    const res = await fetch(`/api/clientes/${cliente.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) return { ok: false, error: body.error ?? 'Não foi possível salvar as alterações.' }
    window.location.href = '/clientes'
    return { ok: true }
  }

  return (
    <ClientForm
      initial={{
        tipoPessoa: cliente.tipo_pessoa,
        nome: cliente.nome,
        cpfOuCnpj: cliente.cpf_ou_cnpj,
        email: cliente.email ?? '',
        telefone: cliente.telefone ?? '',
        enderecoCompleto: cliente.endereco_completo ?? '',
        notasInternas: cliente.notas_internas ?? '',
        dataNascimento: cliente.data_nascimento ?? '',
      }}
      onSubmit={onSubmit}
      onCancel={() => router.push('/clientes')}
      submitLabel='Salvar alterações'
    />
  )
}
