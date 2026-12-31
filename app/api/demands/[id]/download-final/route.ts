import { NextRequest, NextResponse } from 'next/server'
import { loadDemandContext, requestOrigin } from '@/lib/demand-actor'
import { canOperate } from '@/lib/demand-flow'
import { checkDeliveryForExport } from '@/lib/ai/delivery-export'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// GET /api/demands/[id]/download-final: Camada 3 do cerco. Só entrega o arquivo se a demanda está
// "Finalizada" E existe assinatura válida; senão 403. Membros do escritório apenas (a equipe PennaJus não baixa peça assinada).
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

  const check = await checkDeliveryForExport(ctx.db, sig.delivery_id, async () => {
    const { data: blob, error: dlError } = await ctx.db.storage.from(file.bucket_name).download(file.storage_path)
    if (dlError || !blob) throw new Error('Não foi possível ler o arquivo da versão assinada.')
    return blob.text()
  })
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: check.status })

  const origin = requestOrigin(request.headers)
  await ctx.db.from('audit_logs').insert({
    organization_id: ctx.demand.organization_id, user_id: ctx.user.id, action: 'final_download', entity: 'demands',
    entity_id: ctx.demand.id, new_data: { signature_id: sig.id, delivery_id: sig.delivery_id }, ip_address: origin.ip, user_agent: origin.userAgent,
  })

  if (check.formatVersion === 2) {
    return new NextResponse(check.parsed.documento ?? '', {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="${file.original_name || 'peca-final.txt'}"`,
      },
    })
  }

  const { data: signed, error } = await ctx.db.storage.from(file.bucket_name)
    .createSignedUrl(file.storage_path, 60, { download: file.original_name || 'peca-final' })
  if (error || !signed) return NextResponse.json({ error: 'Não foi possível gerar o link do arquivo.' }, { status: 500 })
  return NextResponse.redirect(signed.signedUrl)
}
