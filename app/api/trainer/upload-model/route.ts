import { NextRequest, NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { createServiceClient } from '@/lib/supabase/server'
import { requireTrainer } from '@/lib/trainer-access'
import {
  TRAINING_MODELS_BUCKET,
  TRAINING_MODEL_MAX_BYTES,
  TRAINING_MODEL_EXT,
  detectTrainingModelMime,
} from '@/lib/trainer'
import { LEGAL_AREAS, type LegalArea } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const AREA_SLUGS: ReadonlySet<LegalArea> = new Set(LEGAL_AREAS.map((a) => a.slug))

// POST /api/trainer/upload-model (multipart: file, area_of_law, notes?)
// Sobe o arquivo para o bucket privado training-models e cria 1 linha em training_models.
// Magic bytes decidem o mime real — mime declarado pelo navegador é descartado.
export async function POST(request: NextRequest) {
  const access = await requireTrainer()
  if (access instanceof NextResponse) return access

  const form = await request.formData().catch(() => null)
  const file = form?.get('file') as unknown as { size?: number; name?: string; type?: string; arrayBuffer?: () => Promise<ArrayBuffer> } | null
  const areaRaw = String(form?.get('area_of_law') ?? '')
  const notes = String(form?.get('notes') ?? '').trim() || null

  if (!file || typeof file.arrayBuffer !== 'function' || !file.size) {
    return NextResponse.json({ error: 'Selecione o arquivo do modelo.' }, { status: 400 })
  }
  if (!AREA_SLUGS.has(areaRaw as LegalArea)) {
    return NextResponse.json({ error: 'Área do direito inválida.' }, { status: 400 })
  }
  const area = areaRaw as LegalArea

  if (file.size > TRAINING_MODEL_MAX_BYTES) {
    return NextResponse.json({ error: 'Arquivo acima de 10 MB.' }, { status: 413 })
  }

  const bytes = new Uint8Array(await file.arrayBuffer())
  const realMime = detectTrainingModelMime(bytes)
  if (!realMime) {
    return NextResponse.json({ error: 'Formato inválido: envie PDF ou DOCX.' }, { status: 415 })
  }

  const modelId = randomUUID()
  const ext = TRAINING_MODEL_EXT[realMime]
  const storagePath = `${modelId}.${ext}`

  const service = createServiceClient()
  const { error: upErr } = await service.storage.from(TRAINING_MODELS_BUCKET).upload(storagePath, bytes, {
    contentType: realMime,
  })
  if (upErr) {
    return NextResponse.json({ error: 'Erro ao enviar o arquivo: ' + upErr.message }, { status: 500 })
  }

  const { data: inserted, error: insErr } = await service.from('training_models').insert({
    id: modelId,
    uploaded_by: access.userId,
    area_of_law: area,
    storage_path: storagePath,
    original_filename: file.name ?? 'sem-nome',
    file_size: file.size,
    mime_type: realMime,
    authorship_confirmed: true,
    notes,
  }).select('id, storage_path').single()

  if (insErr || !inserted) {
    // Compensação: não deixa arquivo órfão no bucket.
    await service.storage.from(TRAINING_MODELS_BUCKET).remove([storagePath])
    return NextResponse.json({ error: 'Erro ao registrar o modelo: ' + (insErr?.message ?? 'desconhecido') }, { status: 500 })
  }

  await service.from('audit_logs').insert({
    organization_id: null,
    user_id: access.userId,
    action: 'training_model_uploaded',
    entity: 'training_models',
    entity_id: inserted.id,
    new_data: { area_of_law: area, storage_path: storagePath, mime_type: realMime, file_size: file.size },
  })

  return NextResponse.json({ id: inserted.id, storage_path: inserted.storage_path }, { status: 201 })
}
