import { NextRequest, NextResponse } from 'next/server'
import { loadDemandContext, requestOrigin } from '@/lib/demand-actor'
import { canOperate } from '@/lib/demand-flow'
import { loadOfficeBranding } from '@/lib/office-branding'
import { toDocxFileName, txtToDocxBuffer } from '@/lib/txt-to-docx'
import { checkDeliveryForExport } from '@/lib/ai/delivery-export'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// GET /api/demands/[id]/download-final/docx: mesma semântica da rota .../download-final
// (só pós-assinatura, membros do escritório apenas), mas converte o TXT em DOCX
// com branding do escritório no servidor.
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  const loaded = await loadDemandContext(params.id)
  if (!loaded.ok) return NextResponse.json({ error: loaded.error }, { status: loaded.status })
  const { ctx } = loaded

  if (ctx.actor.staff || !canOperate(ctx.actor)) return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })

  const { data: sig } = await ctx.db.from('demand_signatures').select('id, delivery_id').eq('demand_id', ctx.demand.id).maybeSingle()
  if (ctx.demand.status !== 'finalized' || !sig) {
    return NextResponse.json({ error: 'Disponível após o Checkpoint de Assinatura.' }, { status: 403 })
  }

  const { data: file } = await ctx.db.from('delivery_files').select('bucket_name, storage_path, original_name')
    .eq('delivery_id', sig.delivery_id).order('created_at', { ascending: true }).limit(1).maybeSingle()
  if (!file) return NextResponse.json({ error: 'Arquivo da versão assinada não encontrado.' }, { status: 404 })

  const { data: blob, error: dlError } = await ctx.db.storage.from(file.bucket_name).download(file.storage_path)
  if (dlError || !blob) return NextResponse.json({ error: 'Não foi possível ler o arquivo original.' }, { status: 500 })

  const rawText = await blob.text()
  const check = await checkDeliveryForExport(ctx.db, sig.delivery_id, async () => rawText)
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: check.status })

  const textForDocx = check.formatVersion === 2 ? (check.parsed.documento ?? '') : rawText
  const branding = await loadOfficeBranding(ctx.db, ctx.demand.organization_id)
  const docxBuffer = await txtToDocxBuffer(textForDocx, branding)
  const docxName = toDocxFileName(file.original_name || 'peca-final')

  const origin = requestOrigin(request.headers)
  await ctx.db.from('audit_logs').insert({
    organization_id: ctx.demand.organization_id, user_id: ctx.user.id, action: 'final_download_docx', entity: 'demands',
    entity_id: ctx.demand.id, new_data: { signature_id: sig.id, delivery_id: sig.delivery_id }, ip_address: origin.ip, user_agent: origin.userAgent,
  })

  return new NextResponse(new Uint8Array(docxBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Disposition': `attachment; filename="${docxName}"`,
      'Content-Length': String(docxBuffer.length),
    },
  })
}
