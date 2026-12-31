import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { loadDemandContext } from '@/lib/demand-actor'
import { canReadDraft } from '@/lib/demand-flow'
import { loadOfficeBranding } from '@/lib/office-branding'
import { toDocxFileName, txtToDocxBuffer } from '@/lib/txt-to-docx'
import { checkDeliveryForExport } from '@/lib/ai/delivery-export'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// GET /api/demandas/arquivo/[fileId]/docx: converte a versão TXT da peça em DOCX
// sob demanda. Mesma autorização de leitura que a rota do arquivo original.
export async function GET(_req: NextRequest, { params }: { params: { fileId: string } }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const db = createServiceClient()
  const { data: file } = await db.from('delivery_files')
    .select('storage_path, bucket_name, original_name, delivery_id, deliveries(demand_id)').eq('id', params.fileId).maybeSingle()
  if (!file) return NextResponse.json({ error: 'Arquivo não encontrado' }, { status: 404 })

  const d = file.deliveries as unknown as { demand_id: string } | { demand_id: string }[] | null
  const demandId = Array.isArray(d) ? d[0]?.demand_id : d?.demand_id
  if (!demandId) return NextResponse.json({ error: 'Arquivo não encontrado' }, { status: 404 })

  const loaded = await loadDemandContext(demandId)
  if (!loaded.ok) return NextResponse.json({ error: 'Arquivo não encontrado' }, { status: 404 })
  if (!canReadDraft(loaded.ctx.actor)) return NextResponse.json({ error: 'Arquivo não encontrado' }, { status: 404 })

  const { data: blob, error: dlError } = await db.storage.from(file.bucket_name).download(file.storage_path)
  if (dlError || !blob) return NextResponse.json({ error: 'Não foi possível ler o arquivo original.' }, { status: 500 })

  const rawText = await blob.text()
  const check = await checkDeliveryForExport(db, file.delivery_id, async () => rawText)
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: check.status })

  const textForDocx = check.formatVersion === 2 ? (check.parsed.documento ?? '') : rawText
  const branding = await loadOfficeBranding(db, loaded.ctx.demand.organization_id)
  const docxBuffer = await txtToDocxBuffer(textForDocx, branding)
  const docxName = toDocxFileName(file.original_name)

  return new NextResponse(new Uint8Array(docxBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Disposition': `attachment; filename="${docxName}"`,
      'Content-Length': String(docxBuffer.length),
    },
  })
}
