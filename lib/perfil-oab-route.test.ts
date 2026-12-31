// POST /api/perfil/oab: o próprio usuário grava número e UF; OAB verificada não muda por aqui.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { FakeDb, uid } from '@/lib/test-utils/fake-supabase'

const h = vi.hoisted(() => ({ db: null as unknown as { from: (t: string) => unknown }, userId: null as string | null }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: h.userId ? { id: h.userId } : null } }) },
    from: (t: string) => h.db.from(t),
  }),
  createServiceClient: () => h.db,
}))
vi.mock('next/headers', () => ({ cookies: () => ({ get: () => undefined }) }))

import { POST as saveOab } from '@/app/api/perfil/oab/route'

const ORG = uid()
const U = { semUf: uid(), verificado: uid() }
let db: FakeDb
beforeEach(() => {
  db = new FakeDb({
    profiles: [
      { id: U.semUf, role: 'advogado', oab_number: 'SP 123456', oab_uf: null, oab_verified: false },
      { id: U.verificado, role: 'advogado', oab_number: '999', oab_uf: 'RO', oab_verified: true },
    ],
    organization_members: [{ organization_id: ORG, user_id: U.semUf, role: 'lawyer', status: 'active' }],
  })
  h.db = db; h.userId = null
})
const req = (body: unknown) => new NextRequest('http://localhost/api/perfil/oab', { method: 'POST', body: JSON.stringify(body) })
const row = (id: string) => db.rows('profiles').find((p) => p.id === id)!

describe('POST /api/perfil/oab', () => {
  it('sem login: 401', async () => {
    expect((await saveOab(req({ oabNumber: '1', oabUf: 'SP' }))).status).toBe(401)
  })

  it('grava número (só dígitos) e UF do próprio usuário, com audit', async () => {
    h.userId = U.semUf
    const res = await saveOab(req({ oabNumber: 'SP 123456', oabUf: 'sp' }))
    expect(res.status).toBe(200)
    expect(row(U.semUf)).toMatchObject({ oab_number: '123456', oab_uf: 'SP', oab_verified: false })
    const audit = db.rows('audit_logs').find((a) => a.action === 'profile_oab_updated')!
    expect(audit).toMatchObject({ user_id: U.semUf, entity_id: U.semUf, organization_id: ORG })
    expect(audit.previous_data).toMatchObject({ oab_number: 'SP 123456', oab_uf: null })
  })

  it('número sem UF, UF inválida ou tudo vazio: 400 e nada muda', async () => {
    h.userId = U.semUf
    expect((await saveOab(req({ oabNumber: '123456', oabUf: '' }))).status).toBe(400)
    expect((await saveOab(req({ oabNumber: '123456', oabUf: 'XX' }))).status).toBe(400)
    expect((await saveOab(req({ oabNumber: '', oabUf: '' }))).status).toBe(400)
    expect((await saveOab(req({ oabNumber: 123456, oabUf: 'SP' }))).status).toBe(400)
    expect(row(U.semUf)).toMatchObject({ oab_number: 'SP 123456', oab_uf: null })
  })

  it('OAB já verificada não muda pelo Perfil: 409', async () => {
    h.userId = U.verificado
    expect((await saveOab(req({ oabNumber: '111', oabUf: 'SP' }))).status).toBe(409)
    expect(row(U.verificado)).toMatchObject({ oab_number: '999', oab_uf: 'RO' })
  })
})
