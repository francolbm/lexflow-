import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { FakeDb, uid } from '@/lib/test-utils/fake-supabase'

const h = vi.hoisted(() => ({
  db: null as unknown as { from: (t: string) => unknown },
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

import { POST } from '@/app/api/trainer/feedback/route'

const TRAINER = uid(), STAFF = uid(), DEMAND = uid(), DELIVERY = uid(), OTHER_DEMAND = uid()

let db: FakeDb
beforeEach(() => {
  db = new FakeDb({
    profiles: [
      { id: TRAINER, role: 'jurista_treinador' },
      { id: STAFF,   role: 'operador' },
    ],
    demands: [
      { id: DEMAND,       organization_id: uid(), status: 'in_lawyer_review' },
      { id: OTHER_DEMAND, organization_id: uid(), status: 'in_lawyer_review' },
    ],
    deliveries: [
      { id: DELIVERY, demand_id: DEMAND, version_no: 1 },
    ],
  })
  h.db = db
  h.userId = null
})

const req = (body: unknown) => new NextRequest('http://localhost/api/trainer/feedback', {
  method: 'POST',
  body: JSON.stringify(body),
  headers: { 'content-type': 'application/json' },
})

describe('POST /api/trainer/feedback', () => {
  it('sem user → 401', async () => {
    const res = await POST(req({ demand_id: DEMAND, delivery_id: DELIVERY, verdict: 'approved', feedback_text: 'ok' }))
    expect(res.status).toBe(401)
  })

  it('role operador → 403', async () => {
    h.userId = STAFF
    const res = await POST(req({ demand_id: DEMAND, delivery_id: DELIVERY, verdict: 'approved', feedback_text: 'ok' }))
    expect(res.status).toBe(403)
  })

  it('delivery_id inexistente → 404', async () => {
    h.userId = TRAINER
    const res = await POST(req({ demand_id: DEMAND, delivery_id: uid(), verdict: 'approved', feedback_text: 'ok' }))
    expect(res.status).toBe(404)
  })

  it('delivery de outra demanda → 404', async () => {
    h.userId = TRAINER
    const res = await POST(req({ demand_id: OTHER_DEMAND, delivery_id: DELIVERY, verdict: 'approved', feedback_text: 'ok' }))
    expect(res.status).toBe(404)
  })

  it('feedback_text vazio → 400', async () => {
    h.userId = TRAINER
    const res = await POST(req({ demand_id: DEMAND, delivery_id: DELIVERY, verdict: 'approved', feedback_text: '   ' }))
    expect(res.status).toBe(400)
  })

  it('verdict inválido → 400', async () => {
    h.userId = TRAINER
    const res = await POST(req({ demand_id: DEMAND, delivery_id: DELIVERY, verdict: 'maybe', feedback_text: 'ok' }))
    expect(res.status).toBe(400)
  })

  it('payload sem campos obrigatórios → 400', async () => {
    h.userId = TRAINER
    const res = await POST(req({ verdict: 'approved', feedback_text: 'ok' }))
    expect(res.status).toBe(400)
  })

  it('válido → 201, registro em training_feedback + audit_log', async () => {
    h.userId = TRAINER
    const res = await POST(req({ demand_id: DEMAND, delivery_id: DELIVERY, verdict: 'needs_adjustment', feedback_text: 'Rever fundamentação do art. 394.' }))
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.id).toBeTruthy()

    const feedbacks = db.rows('training_feedback')
    expect(feedbacks).toHaveLength(1)
    expect(feedbacks[0]).toMatchObject({
      demand_id: DEMAND,
      delivery_id: DELIVERY,
      trainer_id: TRAINER,
      verdict: 'needs_adjustment',
      feedback_text: 'Rever fundamentação do art. 394.',
    })

    const logs = db.rows('audit_logs')
    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({
      action: 'training_feedback_created',
      user_id: TRAINER,
      entity: 'training_feedback',
    })
  })
})
