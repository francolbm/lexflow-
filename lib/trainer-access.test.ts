import { describe, it, expect, vi, beforeEach } from 'vitest'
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

import { requireTrainer } from '@/lib/trainer-access'

const TRAINER = uid(), STAFF = uid(), ADV = uid()

let db: FakeDb
beforeEach(() => {
  db = new FakeDb({
    profiles: [
      { id: TRAINER, role: 'jurista_treinador' },
      { id: STAFF,   role: 'operador' },
      { id: ADV,     role: 'advogado' },
    ],
  })
  h.db = db
  h.userId = null
})

describe('requireTrainer', () => {
  it('sem user → 401', async () => {
    const res = await requireTrainer()
    expect(res).toBeInstanceOf(Response)
    expect((res as Response).status).toBe(401)
  })

  it('role operador → 403', async () => {
    h.userId = STAFF
    const res = await requireTrainer()
    expect((res as Response).status).toBe(403)
  })

  it('role advogado → 403', async () => {
    h.userId = ADV
    const res = await requireTrainer()
    expect((res as Response).status).toBe(403)
  })

  it('role jurista_treinador → { userId }', async () => {
    h.userId = TRAINER
    const res = await requireTrainer()
    expect(res).toEqual({ userId: TRAINER })
  })

  it('user sem profile → 403', async () => {
    h.userId = uid() // sem linha em profiles
    const res = await requireTrainer()
    expect((res as Response).status).toBe(403)
  })
})
