import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { loadDemandContext } from '@/lib/demand-actor'
import { canReadDraft } from '@/lib/demand-flow'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// GET /api/demandas/arquivo/[fileId]: baixa uma versão (rascunho) da peça, para supervisão e revisão.
// Membros do escritório (dono, advogado, assistente) e a equipe PennaJus em Modo Suporte.
// A versão FINAL assinada só sai por /api/demands/[id]/download-final.
export async function GET(_req: NextRequest, { params }: { params: { fileId: string } }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const db = createServiceClient()
  const { data: file } = await db.from('delivery_files')
    .select('storage_path, bucket_name, original_name, deliveries(demand_id)').eq('id', params.fileId).maybeSingle()
  if (!file) return NextResponse.json({ error: 'Arquivo não encontrado' }, { status: 404 })

  const d = file.deliveries as unknown as { demand_id: string } | { demand_id: string }[] | null
  const demandId = Array.isArray(d) ? d[0]?.demand_id : d?.demand_id
  if (!demandId) return NextResponse.json({ error: 'Arquivo não encontrado' }, { status: 404 })

  const loaded = await loadDemandContext(demandId)
  if (!loaded.ok) return NextResponse.json({ error: 'Arquivo não encontrado' }, { status: 404 })
  if (!canReadDraft(loaded.ctx.actor)) return NextResponse.json({ error: 'Arquivo não encontrado' }, { status: 404 })

  const { data: signed, error } = await db.storage.from(file.bucket_name).createSignedUrl(file.storage_path, 60, { download: file.original_name })
  if (error || !signed) return NextResponse.json({ error: 'Não foi possível gerar o link do arquivo.' }, { status: 500 })
  return NextResponse.redirect(signed.signedUrl)
}
