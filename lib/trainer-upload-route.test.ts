import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { FakeDb, uid } from '@/lib/test-utils/fake-supabase'

const h = vi.hoisted(() => ({
  db: null as unknown as { from: (t: string) => unknown; storage: any },
  userId: null as string | null,
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: h.userId ? { id: h.userId } : null } }) },
    from: (t: string) => h.db.from(t),
  }),
  createServiceClient: () => h.db,
}))
vi.mock('next/headers', () => ({ cookies: () => ({ get: () => undefined }) }))

import { POST } from '@/app/api/trainer/upload-model/route'

const TRAINER = uid(), STAFF = uid()

const PDF_HEADER = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]) // %PDF-
const DOCX_HEADER = new Uint8Array([0x50, 0x4b, 0x03, 0x04])      // PK\x03\x04
const JPG_HEADER = new Uint8Array([0xff, 0xd8, 0xff, 0xe0])

function pdfFile(name = 'modelo.pdf', pad = 100): File {
  const padding = new Uint8Array(pad)
  const bytes = new Uint8Array(PDF_HEADER.length + padding.length)
  bytes.set(PDF_HEADER, 0)
  bytes.set(padding, PDF_HEADER.length)
  return new File([bytes], name, { type: 'application/pdf' })
}
function docxFile(name = 'modelo.docx'): File {
  const bytes = new Uint8Array(DOCX_HEADER.length + 100)
  bytes.set(DOCX_HEADER, 0)
  return new File([bytes], name, { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}
function jpgPretendingPdf(): File {
  const bytes = new Uint8Array(JPG_HEADER.length + 100)
  bytes.set(JPG_HEADER, 0)
  return new File([bytes], 'nao-eh-pdf.pdf', { type: 'application/pdf' })
}
function bigPdfFile(): File {
  const bytes = new Uint8Array(11 * 1024 * 1024)
  bytes.set(PDF_HEADER, 0)
  return new File([bytes], 'grande.pdf', { type: 'application/pdf' })
}

let db: FakeDb
beforeEach(() => {
  db = new FakeDb({
    profiles: [
      { id: TRAINER, role: 'jurista_treinador' },
      { id: STAFF,   role: 'operador' },
    ],
  })
  h.db = db
  h.userId = null
})

function req(form: FormData): NextRequest {
  return new NextRequest('http://localhost/api/trainer/upload-model', { method: 'POST', body: form })
}

describe('POST /api/trainer/upload-model', () => {
  it('sem user → 401', async () => {
    const f = new FormData()
    f.set('file', pdfFile())
    f.set('area_of_law', 'civel_contencioso')
    const res = await POST(req(f))
    expect(res.status).toBe(401)
  })

  it('role operador → 403', async () => {
    h.userId = STAFF
    const f = new FormData()
    f.set('file', pdfFile())
    f.set('area_of_law', 'civel_contencioso')
    const res = await POST(req(f))
    expect(res.status).toBe(403)
  })

  it('area_of_law fora dos 12 slugs → 400', async () => {
    h.userId = TRAINER
    const f = new FormData()
    f.set('file', pdfFile())
    f.set('area_of_law', 'direito_espacial')
    const res = await POST(req(f))
    expect(res.status).toBe(400)
  })

  it('sem arquivo → 400', async () => {
    h.userId = TRAINER
    const f = new FormData()
    f.set('area_of_law', 'civel_contencioso')
    const res = await POST(req(f))
    expect(res.status).toBe(400)
  })

  it('arquivo > 10 MB → 413', async () => {
    h.userId = TRAINER
    const f = new FormData()
    f.set('file', bigPdfFile())
    f.set('area_of_law', 'civel_contencioso')
    const res = await POST(req(f))
    expect(res.status).toBe(413)
  })

  it('jpg com mime declarado pdf → 415 (magic bytes)', async () => {
    h.userId = TRAINER
    const f = new FormData()
    f.set('file', jpgPretendingPdf())
    f.set('area_of_law', 'civel_contencioso')
    const res = await POST(req(f))
    expect(res.status).toBe(415)
  })

  it('PDF válido → 201, registro + arquivo no bucket + audit_log', async () => {
    h.userId = TRAINER
    const f = new FormData()
    f.set('file', pdfFile('peticao-inicial-civel.pdf'))
    f.set('area_of_law', 'civel_contencioso')
    f.set('notes', 'Modelo da Franzen, 2024')
    const res = await POST(req(f))
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.id).toBeTruthy()
    expect(body.storage_path).toMatch(/\.pdf$/)

    const models = db.rows('training_models')
    expect(models).toHaveLength(1)
    expect(models[0]).toMatchObject({
      uploaded_by: TRAINER,
      area_of_law: 'civel_contencioso',
      mime_type: 'application/pdf',
      original_filename: 'peticao-inicial-civel.pdf',
      authorship_confirmed: true,
      notes: 'Modelo da Franzen, 2024',
    })

    const uploaded = Object.keys(db.files).filter(k => k.startsWith('training-models/'))
    expect(uploaded).toHaveLength(1)

    const logs = db.rows('audit_logs')
    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({
      action: 'training_model_uploaded',
      user_id: TRAINER,
      entity: 'training_models',
    })
  })

  it('DOCX válido → 201 com storage_path .docx', async () => {
    h.userId = TRAINER
    const f = new FormData()
    f.set('file', docxFile())
    f.set('area_of_law', 'trabalhista')
    const res = await POST(req(f))
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.storage_path).toMatch(/\.docx$/)
  })
})
