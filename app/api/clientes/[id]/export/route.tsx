import { NextResponse } from 'next/server'
import { pdf } from '@react-pdf/renderer'
import { createServiceClient } from '@/lib/supabase/server'
import { resolveClienteAccess } from '@/lib/clientes-access'
import { RelatorioCliente, type RelatorioDemand } from '@/lib/pdf/relatorio-cliente'
import { LOGO_BUCKET } from '@/lib/logo'
import type { ClienteRow } from '@/lib/clientes'

async function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string))
  return Buffer.concat(chunks)
}

async function logoDataUri(service: ReturnType<typeof createServiceClient>, logoUrl: string | null): Promise<string | null> {
  if (!logoUrl) return null
  const { data, error } = await service.storage.from(LOGO_BUCKET).download(logoUrl)
  if (error || !data) return null
  const buf = Buffer.from(await data.arrayBuffer())
  const mime = logoUrl.endsWith('.png') ? 'image/png' : logoUrl.endsWith('.webp') ? 'image/webp' : 'image/jpeg'
  return `data:${mime};base64,${buf.toString('base64')}`
}

export async function GET(_req: Request, ctx: { params: { id: string } }) {
  const access = await resolveClienteAccess()
  if (access.kind === 'unauthenticated') return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  if (access.kind === 'forbidden') return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const service = createServiceClient()

  const { data: clienteData } = await service.from('clients').select('*').eq('id', ctx.params.id).eq('organization_id', access.organizationId).maybeSingle()
  if (!clienteData) return NextResponse.json({ error: 'Cliente não encontrado.' }, { status: 404 })
  const cliente = clienteData as ClienteRow

  const [{ data: org }, { data: end }] = await Promise.all([
    service.from('organizations').select('name, logo_url, cor_primaria, nome_fantasia_pdf, phone').eq('id', access.organizationId).single(),
    service.from('endereco').select('cnpj, razao_social, cep, logradouro, numero, complemento, bairro, cidade, estado, full_address').eq('organization_id', access.organizationId).maybeSingle(),
  ])

  const { data: demandsRaw } = await service.from('demands')
    .select('id, title, status, created_at').eq('cliente_id', cliente.id).eq('organization_id', access.organizationId)
    .order('created_at', { ascending: false })
  const demands = (demandsRaw ?? []) as RelatorioDemand[]

  const porStatus: Record<string, number> = {}
  for (const d of demands) porStatus[d.status as string] = (porStatus[d.status as string] ?? 0) + 1
  const ultimaAtividade = demands.reduce<string | null>((acc, r) => (acc === null || r.created_at > acc) ? r.created_at : acc, null)

  const logoUri = await logoDataUri(service, (org?.logo_url as string | null) ?? null)

  // Formatação dos campos do rodapé — tudo opcional, campos vazios são omitidos no PDF.
  const digits = (v: string | null | undefined) => String(v ?? '').replace(/\D/g, '')
  const formatCnpj = (v: string | null | undefined) => {
    const d = digits(v); if (d.length !== 14) return null
    return `${d.slice(0,2)}.${d.slice(2,5)}.${d.slice(5,8)}/${d.slice(8,12)}-${d.slice(12,14)}`
  }
  const formatPhone = (v: string | null | undefined) => {
    const d = digits(v); if (d.length < 10 || d.length > 11) return null
    const ddd = d.slice(0, 2); const rest = d.slice(2)
    return rest.length === 9 ? `(${ddd}) ${rest.slice(0,5)}-${rest.slice(5)}` : `(${ddd}) ${rest.slice(0,4)}-${rest.slice(4)}`
  }
  const formatCep = (v: string | null | undefined) => {
    const d = digits(v); if (d.length !== 8) return null
    return `${d.slice(0,5)}-${d.slice(5,8)}`
  }
  const enderecoInline = (() => {
    if (!end) return null
    const parts = [
      [end.logradouro, end.numero].filter(Boolean).join(', '),
      end.complemento,
      end.bairro,
      [end.cidade, end.estado].filter(Boolean).join('/'),
      formatCep(end.cep) && `CEP ${formatCep(end.cep)}`,
    ].filter(Boolean)
    return parts.length === 0 ? null : parts.join(' · ')
  })()

  const stream = await pdf(
    <RelatorioCliente
      cliente={cliente}
      demands={demands}
      kpis={{ total: demands.length, porStatus, ultimaAtividade }}
      orgVisual={{
        nomeFantasia: (org as { nome_fantasia_pdf?: string | null; name: string } | null)?.nome_fantasia_pdf || (org?.name as string) || 'PennaJus',
        corPrimaria: (org as { cor_primaria?: string | null } | null)?.cor_primaria || '#0a192f',
        logoDataUri: logoUri,
      }}
      orgFooter={{
        nome: (end?.razao_social as string | null) || (org?.name as string) || 'PennaJus',
        cnpjFormatado: formatCnpj(end?.cnpj as string | null),
        telefoneFormatado: formatPhone((org as { phone?: string | null } | null)?.phone ?? null),
        enderecoInline,
      }}
    />,
  ).toBuffer() as NodeJS.ReadableStream

  const buffer = await streamToBuffer(stream)

  const slug = (cliente.nome || 'cliente').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

  await service.from('audit_logs').insert({
    action: 'client_report_exported', entity: 'clients', entity_id: cliente.id,
    organization_id: access.organizationId, user_id: access.userId,
    new_data: { total_demandas: demands.length },
  }).then(() => {}, () => {})

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="relatorio-${slug || 'cliente'}.pdf"`,
      'Cache-Control': 'no-store',
    },
  })
}
