'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search, X } from 'lucide-react'

interface Props {
  busca?: string
  tipo?: string
}

// Filter bar da lista principal (só ATIVOS): regra 10/12/2026 — inativos/arquivados
// não aparecem aqui, só na tela separada /clientes/inativos e no fluxo de dedupe.
// Filtro de status foi removido; só sobra busca + tipo (PF/PJ).
export function ClientesFilterBar({ busca = '', tipo = '' }: Props) {
  const router = useRouter()
  const [buscaLocal, setBuscaLocal] = useState(busca)

  const navigateTo = (params: { busca?: string; tipo?: string }) => {
    const sp = new URLSearchParams()
    if (params.busca) sp.set('busca', params.busca)
    if (params.tipo) sp.set('tipo', params.tipo)
    router.push(`/clientes${sp.toString() ? '?' + sp.toString() : ''}`)
  }

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    navigateTo({ busca: buscaLocal, tipo })
  }

  const limparBusca = () => {
    setBuscaLocal('')
    navigateTo({ busca: '', tipo })
  }

  const trocarTipo = (novo: string) => {
    setBuscaLocal('')
    navigateTo({ tipo: novo })
  }

  return (
    <form onSubmit={onSubmit} className='mb-4 flex flex-wrap gap-3'>
      <div className='relative flex-1 min-w-[200px]'>
        <Search className='absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500' />
        <input
          name='busca'
          value={buscaLocal}
          onChange={(e) => setBuscaLocal(e.target.value)}
          placeholder='Buscar por nome ou CPF/CNPJ'
          className='w-full rounded-md border border-white/10 bg-[#0a192f] py-2 pl-9 pr-9 text-sm text-white placeholder:text-gray-500'
        />
        {buscaLocal && (
          <button
            type='button'
            onClick={limparBusca}
            aria-label='Limpar busca'
            className='absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-400 hover:bg-white/10 hover:text-white'
          >
            <X className='h-4 w-4' />
          </button>
        )}
      </div>
      <select
        name='tipo'
        value={tipo}
        onChange={(e) => trocarTipo(e.target.value)}
        className='rounded-md border border-white/10 bg-[#0a192f] px-3 py-2 text-sm text-white'
      >
        <option value=''>PF + PJ</option>
        <option value='PF'>PF</option>
        <option value='PJ'>PJ</option>
      </select>
      <button type='submit' className='rounded-md border border-white/10 px-4 py-2 text-sm text-white hover:bg-white/5'>Filtrar</button>
    </form>
  )
}
