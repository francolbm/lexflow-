import { NextRequest, NextResponse } from 'next/server'
import { loadDemandContext } from '@/lib/demand-actor'
import { decideFlowAction } from '@/lib/demand-flow'
import { parseAiOutput } from '@/lib/ai/document-tags'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const MAX_BYTES = 20 * 1024 * 1024

// POST /api/demands/[id]/upload-version (multipart: file, notes?): "Ajustar rascunho". O assistente envia a versão
// editada por ele durante a supervisão. A demanda continua "Em Supervisão"; a versão nova vira a mais recente.
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const loaded = await loadDemandContext(params.id)
  if (!loaded.ok) return NextResponse.json({ error: loaded.error }, { status: loaded.status })
  const { ctx } = loaded

  const d = decideFlowAction('upload_version', ctx.demand.status, ctx.actor)
  if (!d.ok) return NextResponse.json({ error: d.error }, { status: d.status })

  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: 'Selecione o arquivo da versão.' }, { status: 400 })
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'Arquivo acima de 20 MB.' }, { status: 400 })
  const notes = String(form?.get('notes') ?? '').trim() || null

  const { db, demand, user } = ctx
  const { count } = await db.from('deliveries').select('id', { count: 'exact', head: true }).eq('demand_id', demand.id)
  const versionNo = (count || 0) + 1

  // Humano entrega arquivo. Se for .txt com tags <documento>, mantém modo estrito (format_version=2).
  // Senão (DOCX, PDF, TXT sem tags), grava como 1 para a exportação servir o arquivo inteiro.
  let formatVersion: 1 | 2 = 1
  if (file.type === 'text/plain' || /\.txt$/i.test(file.name)) {
    const probe = await file.slice().text().catch(() => '')
    if (probe && parseAiOutput(probe).documento) formatVersion = 2
  }

  const { data: delivery, error: dErr } = await db.from('deliveries').insert({
    demand_id: demand.id, organization_id: demand.organization_id, version_no: versionNo, delivered_by: user.id,
    notes: notes ?? 'Versão ajustada pelo escritório', visible_to_client: false, generated_by_ai: false, format_version: formatVersion,
  }).select().single()
  if (dErr || !delivery) return NextResponse.json({ error: 'Erro ao registrar a versão: ' + (dErr?.message || 'erro desconhecido') }, { status: 500 })

  const safeName = file.name.replace(/[^\w.\-]+/g, '_')
  const filePath = `${demand.organization_id}/deliveries/${demand.id}/${versionNo}-${safeName}`
  const { error: upErr } = await db.storage.from('delivery-files').upload(filePath, Buffer.from(await file.arrayBuffer()), {
    contentType: file.type || 'application/octet-stream',
  })
  if (upErr) {
    await db.from('deliveries').delete().eq('id', delivery.id) // não deixa versão sem arquivo
    return NextResponse.json({ error: 'Erro ao enviar o arquivo: ' + upErr.message }, { status: 500 })
  }
  await db.from('delivery_files').insert({
    delivery_id: delivery.id, organization_id: demand.organization_id, uploaded_by: user.id, bucket_name: 'delivery-files',
    storage_path: filePath, original_name: file.name, mime_type: file.type || null,
  })
  await db.from('audit_logs').insert({
    organization_id: demand.organization_id, user_id: user.id, action: 'upload_version', entity: 'deliveries', entity_id: delivery.id,
    new_data: { demand_id: demand.id, version_no: versionNo, ...(ctx.support ? { support_mode: true, support_reason: ctx.support.reason } : {}) },
  })
  return NextResponse.json({ success: true, versionNo })
}
