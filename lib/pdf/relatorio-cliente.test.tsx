import { describe, it, expect } from 'vitest'
import { pdf } from '@react-pdf/renderer'
import { RelatorioCliente, type OrgFooter } from './relatorio-cliente'
import type { ClienteRow } from '@/lib/clientes'

const cliente: ClienteRow = {
  id: 'c1', organization_id: 'o1', tipo_pessoa: 'PF',
  nome: 'João da Silva', cpf_ou_cnpj: '11144477735', cpf_ou_cnpj_formatado: '111.444.777-35',
  email: 'joao@x.com', telefone: null, endereco_completo: null, notas_internas: null,
  data_nascimento: null,
  motivo_inativacao_tipo: null, motivo_inativacao_texto: null, inativado_em: null, inativado_por: null,
  status: 'ativo', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
}

const demands = [
  { id: 'd1', title: 'Contrato 1', status: 'finalized' as const, created_at: '2026-10-10T00:00:00Z' },
  { id: 'd2', title: 'Petição inicial', status: 'in_ai_production' as const, created_at: '2026-11-01T00:00:00Z' },
]

const kpis = { total: 2, porStatus: { finalized: 1, in_ai_production: 1 }, ultimaAtividade: '2026-11-01T00:00:00Z' }

async function render(
  orgVisual: { nomeFantasia: string; corPrimaria: string; logoDataUri: string | null },
  orgFooter?: OrgFooter,
): Promise<Buffer> {
  const stream = await pdf(<RelatorioCliente cliente={cliente} demands={demands} kpis={kpis} orgVisual={orgVisual} orgFooter={orgFooter} />).toBuffer() as NodeJS.ReadableStream
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string))
  return Buffer.concat(chunks)
}

describe('RelatorioCliente PDF', () => {
  it('gera PDF válido com identidade default', async () => {
    const buf = await render({ nomeFantasia: 'PennaJus', corPrimaria: '#0a192f', logoDataUri: null })
    expect(buf.length).toBeGreaterThan(500)
    expect(buf.subarray(0, 4).toString()).toBe('%PDF')
  })

  it('gera PDF válido com cor customizada e sem crash', async () => {
    const buf = await render({ nomeFantasia: 'Franco Advocacia', corPrimaria: '#aabbcc', logoDataUri: null })
    expect(buf.length).toBeGreaterThan(500)
    expect(buf.subarray(0, 4).toString()).toBe('%PDF')
  })

  it('cor hex inválida cai no fallback sem quebrar', async () => {
    const buf = await render({ nomeFantasia: 'Lixo', corPrimaria: 'vermelho', logoDataUri: null })
    expect(buf.subarray(0, 4).toString()).toBe('%PDF')
  })

  it('renderiza rodapé completo com CNPJ, telefone e endereço', async () => {
    const buf = await render(
      { nomeFantasia: 'PennaJus', corPrimaria: '#0a192f', logoDataUri: null },
      {
        nome: 'PennaJus Tecnologia e Soluções IA Ltda',
        cnpjFormatado: '45.653.733/0001-63',
        telefoneFormatado: '(69) 99323-7156',
        enderecoInline: 'Rua João Paulo, 2501 · Novo Horizonte · Porto Velho/RO · CEP 76810-154',
      },
    )
    expect(buf.subarray(0, 4).toString()).toBe('%PDF')
    expect(buf.length).toBeGreaterThan(500)
  })

  it('rodapé com campos parciais omite os vazios sem quebrar', async () => {
    const buf = await render(
      { nomeFantasia: 'Escritório X', corPrimaria: '#0a192f', logoDataUri: null },
      { nome: 'Escritório X', cnpjFormatado: null, telefoneFormatado: null, enderecoInline: null },
    )
    expect(buf.subarray(0, 4).toString()).toBe('%PDF')
  })
}, { timeout: 30000 })
