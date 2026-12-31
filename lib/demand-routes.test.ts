// Ciclo completo da demanda no modelo v2, pelas rotas reais, com Supabase em memória.
// Cobre: Bug 1 (equipe altera -> escritório lê), papéis (403), cerco da assinatura e download final.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { FakeDb, uid } from '@/lib/test-utils/fake-supabase'
import { createSupportToken, SUPPORT_COOKIE } from '@/lib/support-mode'
import { SIGNATURE_DECLARATION } from '@/lib/signature'

const h = vi.hoisted(() => ({
  db: null as unknown as { from: (t: string) => unknown },
  userId: null as string | null,
  cookies: {} as Record<string, string>,
  aiFail: false,
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: h.userId ? { id: h.userId } : null } }) },
    from: (t: string) => h.db.from(t),
  }),
  createServiceClient: () => h.db,
}))
vi.mock('next/headers', () => ({
  cookies: () => ({ get: (n: string) => (h.cookies[n] !== undefined ? { value: h.cookies[n] } : undefined) }),
}))
vi.mock('@/lib/ai/claude', () => ({
  TRUNCATION_NOTICE: '[truncado]',
  generateWithClaudeDetailed: vi.fn(async () => {
    if (h.aiFail) throw new Error('falha simulada da IA')
    // Regra A: IA sempre volta com tags <documento>/<notas_ao_advogado>
    return { text: '<documento>MINUTA GERADA PELA IA</documento>\n<notas_ao_advogado></notas_ao_advogado>', truncated: false }
  }),
}))
vi.mock('@/lib/ai/extract-text', () => ({ extractSupportFilesText: async () => '' }))

import { POST as generateDraft } from '@/app/api/ai/generate-draft/route'
import { POST as forward } from '@/app/api/demands/[id]/forward-to-reviewer/route'
import { POST as requestAdjustment } from '@/app/api/demands/[id]/request-adjustment/route'
import { POST as approveForSigning } from '@/app/api/demands/[id]/approve-for-signing/route'
import { POST as sign } from '@/app/api/demands/[id]/sign/route'
import { POST as returnToReview } from '@/app/api/demands/[id]/return-to-review/route'
import { GET as downloadFinal } from '@/app/api/demands/[id]/download-final/route'
import { POST as supportAction } from '@/app/api/demands/[id]/support-action/route'
import { POST as createDemand } from '@/app/api/demandas/route'

const ORG = uid(), OTHER_ORG = uid(), DEMAND = uid()
const U = { staff: uid(), assistant: uid(), reviewer: uid(), owner: uid(), outsider: uid(), noOab: uid() }

let db: FakeDb
function seed() {
  db = new FakeDb({
    profiles: [
      { id: U.staff, role: 'admin' }, { id: U.assistant, role: 'assistente' }, { id: U.reviewer, role: 'advogado', oab_number: '123456', oab_uf: 'SP' },
      { id: U.owner, role: 'advogado' }, { id: U.outsider, role: 'advogado' },
      { id: U.noOab, role: 'advogado', oab_number: '123456', oab_uf: null },
    ],
    organization_members: [
      { organization_id: ORG, user_id: U.assistant, role: 'assistant', status: 'active', is_reviewer: false },
      { organization_id: ORG, user_id: U.reviewer, role: 'lawyer', status: 'active', is_reviewer: true },
      { organization_id: ORG, user_id: U.owner, role: 'admin', status: 'active', is_reviewer: false },
      { organization_id: OTHER_ORG, user_id: U.outsider, role: 'lawyer', status: 'active', is_reviewer: true },
      { organization_id: ORG, user_id: U.noOab, role: 'lawyer', status: 'active', is_reviewer: true },
    ],
    demands: [{ id: DEMAND, organization_id: ORG, status: 'received', adjustment_notes: null, title: 'Petição', demand_type: 'petition' }],
  })
  h.db = db; h.userId = null; h.cookies = {}; h.aiFail = false
}

const ctx = { params: { id: DEMAND } }
const req = (body?: unknown, headers: Record<string, string> = {}) =>
  new NextRequest('http://localhost/api', { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body), headers })
const as = (userId: string | null) => { h.userId = userId }
const status = () => db.rows('demands')[0].status as string
const put = (s: string) => { db.rows('demands')[0].status = s }
// Task #18: semeia uma versão assinável (delivery + arquivo no storage) com o texto dado.
async function seedVersion(text: string) {
  const delivery = { id: uid(), demand_id: DEMAND, organization_id: ORG, version_no: 1 }
  db.rows('deliveries').push(delivery)
  const storage_path = 'x/v1.txt'
  db.rows('delivery_files').push({ delivery_id: delivery.id, bucket_name: 'delivery-files', storage_path, original_name: 'peca.txt', created_at: '2026-01-01' })
  await db.storage.from('delivery-files').upload(storage_path, text)
  return delivery
}

beforeEach(seed)

describe('Bug 1 — a equipe altera, o escritório enxerga', () => {
  it('sem Modo Suporte a equipe não grava (403) e a demanda não muda', async () => {
    as(U.staff)
    const res = await supportAction(req({ action: 'status', newStatus: 'in_supervision' }), ctx)
    expect(res.status).toBe(403)
    expect(status()).toBe('received')
  })

  it('com Modo Suporte: staff muda o status -> o assistente do escritório lê o status novo, com histórico e audit com motivo', async () => {
    as(U.staff)
    h.cookies[SUPPORT_COOKIE] = createSupportToken(U.staff, 'Cliente reportou demanda travada na fila')
    const res = await supportAction(req({ action: 'status', newStatus: 'in_supervision' }), ctx)
    expect(res.status).toBe(200)

    // leitura do lado do escritório (outro usuário, mesma base)
    as(U.assistant)
    const read = await db.from('demands').select('status').eq('id', DEMAND).single()
    expect(read.data.status).toBe('in_supervision')
    const hist = db.rows('demand_status_history')
    expect(hist).toHaveLength(1)
    expect(hist[0]).toMatchObject({ previous_status: 'received', new_status: 'in_supervision', changed_by: U.staff })
    const audit = db.rows('audit_logs')[0]
    expect(audit.action).toBe('support_status_update')
    expect(audit.new_data).toMatchObject({ support_mode: true, support_reason: 'Cliente reportou demanda travada na fila' })
  })

  it('token de suporte de outro usuário não vale; staff não finaliza', async () => {
    as(U.staff)
    h.cookies[SUPPORT_COOKIE] = createSupportToken(U.owner, 'motivo suficientemente longo')
    expect((await supportAction(req({ action: 'status', newStatus: 'in_supervision' }), ctx)).status).toBe(403)
    h.cookies[SUPPORT_COOKIE] = createSupportToken(U.staff, 'motivo suficientemente longo')
    expect((await supportAction(req({ action: 'status', newStatus: 'finalized' }), ctx)).status).toBe(409)
  })

  it('membro do escritório não usa a rota de suporte', async () => {
    as(U.owner)
    expect((await supportAction(req({ action: 'status', newStatus: 'in_supervision' }), ctx)).status).toBe(403)
  })
})

describe('papéis: 403, 404 e 409', () => {
  it('sem login: 401 em todas as rotas', async () => {
    as(null)
    for (const r of [forward, requestAdjustment, approveForSigning, sign]) expect((await r(req({}), ctx)).status).toBe(401)
    expect((await downloadFinal(req(), ctx)).status).toBe(401)
    expect((await generateDraft(req({ demandId: DEMAND }))).status).toBe(401)
  })

  it('quem é de outro escritório não vê a demanda (404)', async () => {
    as(U.outsider)
    for (const r of [forward, requestAdjustment, approveForSigning, sign]) expect((await r(req({ notes: 'x', declaration_accepted: true }), ctx)).status).toBe(404)
    expect((await downloadFinal(req(), ctx)).status).toBe(404)
    expect((await generateDraft(req({ demandId: DEMAND }))).status).toBe(404)
  })

  it.each([['assistente', () => U.assistant], ['dono sem is_reviewer', () => U.owner]])('%s: 403 em pedir ajustes, aprovar e assinar', async (_n, who) => {
    as(who())
    put('in_lawyer_review')
    expect((await requestAdjustment(req({ notes: 'refazer' }), ctx)).status).toBe(403)
    expect((await approveForSigning(req(), ctx)).status).toBe(403)
    put('signature_checkpoint')
    expect((await sign(req({ declaration_accepted: true }), ctx)).status).toBe(403)
    expect(status()).toBe('signature_checkpoint')
    expect(db.rows('demand_signatures')).toHaveLength(0)
  })

  it('revisor não é operador do rascunho? Pode: dono/advogado/assistente geram; ação fora do status = 409', async () => {
    as(U.reviewer)
    put('in_lawyer_review')
    expect((await generateDraft(req({ demandId: DEMAND }))).status).toBe(409)
    expect((await forward(req(), ctx)).status).toBe(409)
    put('received')
    expect((await approveForSigning(req(), ctx)).status).toBe(409)
    expect((await sign(req({ declaration_accepted: true }), ctx)).status).toBe(409)
  })

  it('a equipe PennaJus (mesmo em Modo Suporte) não assina nem aprova', async () => {
    as(U.staff)
    h.cookies[SUPPORT_COOKIE] = createSupportToken(U.staff, 'intervenção de suporte técnico')
    put('signature_checkpoint')
    expect((await sign(req({ declaration_accepted: true }), ctx)).status).toBe(403)
    put('in_lawyer_review')
    expect((await approveForSigning(req(), ctx)).status).toBe(403)
  })
})

describe('ciclo completo v2', () => {
  it('Recebido → IA → Supervisão → Revisão → Ajustes → Supervisão → Revisão → Checkpoint → Finalizado, com download travado até assinar', async () => {
    // 1) assistente gera o rascunho (manual)
    as(U.assistant)
    let res = await generateDraft(req({ demandId: DEMAND }))
    expect(res.status).toBe(200)
    expect(status()).toBe('in_supervision')
    expect(db.rows('deliveries')).toHaveLength(1)
    expect(db.rows('deliveries')[0]).toMatchObject({ version_no: 1, generated_by_ai: true, visible_to_client: false })

    // 2) encaminha ao revisor
    res = await forward(req(), ctx)
    expect(res.status).toBe(200)
    expect(status()).toBe('in_lawyer_review')

    // 3) revisor pede ajustes (sem texto = 400) e a IA regera -> volta para a supervisão com v2
    as(U.reviewer)
    expect((await requestAdjustment(req({ notes: '  ' }), ctx)).status).toBe(400)
    res = await requestAdjustment(req({ notes: 'Incluir pedido de tutela de urgência' }), ctx)
    expect(res.status).toBe(200)
    expect(status()).toBe('in_supervision')
    expect(db.rows('deliveries').map((d) => d.version_no)).toEqual([1, 2])
    expect(db.rows('demands')[0].adjustment_notes).toBe('Incluir pedido de tutela de urgência')
    expect(db.rows('audit_logs').some((a) => a.action === 'demand_request_adjustment')).toBe(true)

    // 4) assistente encaminha de novo; revisor aprova para assinatura
    as(U.assistant)
    expect((await forward(req(), ctx)).status).toBe(200)
    as(U.reviewer)
    expect((await approveForSigning(req(), ctx)).status).toBe(200)
    expect(status()).toBe('signature_checkpoint')

    // download final travado antes da assinatura (Camada 3)
    expect((await downloadFinal(req(), ctx)).status).toBe(403)

    // 5) assinatura exige a declaração aceita
    expect((await sign(req({}), ctx)).status).toBe(400)
    expect((await sign(req({ declaration_accepted: false }), ctx)).status).toBe(400)
    expect(status()).toBe('signature_checkpoint')
    expect(db.rows('demand_signatures')).toHaveLength(0)

    res = await sign(req({ declaration_accepted: true }, { 'x-forwarded-for': '203.0.113.7, 10.0.0.1', 'user-agent': 'vitest' }), ctx)
    expect(res.status).toBe(200)
    expect(status()).toBe('finalized')

    const sig = db.rows('demand_signatures')[0]
    expect(sig.signature_declaration).toBe(SIGNATURE_DECLARATION)
    expect(sig).toMatchObject({ signed_by: U.reviewer, oab_validation_source: 'stub', ip_address: '203.0.113.7', user_agent: 'vitest', oab_number: '123456' })
    expect(sig.oab_validated_at).toBeTruthy()
    expect(sig.delivery_id).toBe(db.rows('deliveries').find((d) => d.version_no === 2)!.id)
    const signedAudit = db.rows('audit_logs').find((a) => a.action === 'demand_signed')!
    expect(signedAudit.new_data).toMatchObject({ declaration: SIGNATURE_DECLARATION, ip_address: '203.0.113.7', oab_validation_source: 'stub' })

    // 6) download final liberado só para quem é do escritório; staff e estranho não
    db.rows('delivery_files').push({ delivery_id: sig.delivery_id, bucket_name: 'delivery-files', storage_path: 'x/v2.txt', original_name: 'peca.txt', created_at: '2026-01-01' })
    // delivery foi gerado pelo mock com tags <documento>, logo format_version=2 → download extrai e serve inline.
    await db.storage.from('delivery-files').upload('x/v2.txt', '<documento>MINUTA v2</documento>\n<notas_ao_advogado></notas_ao_advogado>')
    as(U.assistant)
    const dl = await downloadFinal(req(), ctx)
    expect(dl.status).toBe(200)
    expect(await dl.text()).toContain('MINUTA v2')
    expect(db.rows('audit_logs').some((a) => a.action === 'final_download')).toBe(true)
    as(U.staff)
    expect((await downloadFinal(req(), ctx)).status).toBe(403)
    as(U.outsider)
    expect((await downloadFinal(req(), ctx)).status).toBe(404)
  })

  it('assinatura repetida é idempotente: não duplica e não quebra', async () => {
    as(U.reviewer); put('signature_checkpoint')
    db.rows('deliveries').push({ id: uid(), demand_id: DEMAND, version_no: 1 })
    expect((await sign(req({ declaration_accepted: true }), ctx)).status).toBe(200)
    expect((await sign(req({ declaration_accepted: true }), ctx)).status).toBe(409) // já finalizada
    expect(db.rows('demand_signatures')).toHaveLength(1)
  })

  it('falha da IA devolve a demanda ao status anterior (nada fica preso em "Em Produção IA")', async () => {
    as(U.assistant); h.aiFail = true
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await generateDraft(req({ demandId: DEMAND }))
    expect(res.status).toBe(500)
    expect(status()).toBe('received')
    expect(db.rows('deliveries')).toHaveLength(0)
  })

  it('encaminhar sem nenhuma versão é 409', async () => {
    as(U.assistant); put('in_supervision')
    const res = await forward(req(), ctx)
    expect(res.status).toBe(409)
    expect(status()).toBe('in_supervision')
  })
})

describe('Task #18 Fase D — voltar para revisão (desfaz approve_for_signing)', () => {
  it('revisor volta do signature_checkpoint para in_lawyer_review e grava audit com contagem de marcadores', async () => {
    as(U.reviewer); put('signature_checkpoint')
    db.rows('deliveries').push({ id: uid(), demand_id: DEMAND, version_no: 1 })
    const res = await returnToReview(req({ markers_count: 3 }), ctx)
    expect(res.status).toBe(200)
    expect(status()).toBe('in_lawyer_review')
    const audit = db.rows('audit_logs').find((a) => a.action === 'demand_returned_to_review')
    expect(audit).toBeTruthy()
    expect(audit!.new_data).toMatchObject({ markers_count: 3, from: 'signature_checkpoint' })
  })

  it('markers_count é opcional (payload vazio funciona; audit registra sem contagem)', async () => {
    as(U.reviewer); put('signature_checkpoint')
    db.rows('deliveries').push({ id: uid(), demand_id: DEMAND, version_no: 1 })
    const res = await returnToReview(req({}), ctx)
    expect(res.status).toBe(200)
    const audit = db.rows('audit_logs').find((a) => a.action === 'demand_returned_to_review')
    expect(audit!.new_data).toMatchObject({ from: 'signature_checkpoint' })
    expect(audit!.new_data.markers_count).toBeUndefined()
  })

  it('não-revisor é 403; status errado é 409; sem login é 401', async () => {
    as(null)
    expect((await returnToReview(req({}), ctx)).status).toBe(401)
    as(U.assistant); put('signature_checkpoint')
    expect((await returnToReview(req({}), ctx)).status).toBe(403)
    as(U.owner); put('signature_checkpoint')
    expect((await returnToReview(req({}), ctx)).status).toBe(403)
    as(U.reviewer); put('in_lawyer_review')
    expect((await returnToReview(req({}), ctx)).status).toBe(409)
    as(U.reviewer); put('finalized')
    expect((await returnToReview(req({}), ctx)).status).toBe(409)
  })

  it('staff em Modo Suporte não usa esta rota (support-action já faz isso) -> 403', async () => {
    as(U.staff); put('signature_checkpoint')
    h.cookies[SUPPORT_COOKIE] = createSupportToken(U.staff, 'tentativa indevida de voltar')
    expect((await returnToReview(req({}), ctx)).status).toBe(403)
  })

  it('outsider de outro escritório recebe 404', async () => {
    as(U.outsider); put('signature_checkpoint')
    expect((await returnToReview(req({}), ctx)).status).toBe(404)
  })
})

describe('Task #18 — assinatura bloqueada quando a peça tem lacunas', () => {
  it('texto com [A COMPLETAR] devolve 422, não assina e registra audit de bloqueio', async () => {
    as(U.reviewer); put('signature_checkpoint')
    await seedVersion('Dá-se à causa R$ 100,00.\nSão Paulo, [A COMPLETAR].\nOAB/SP nº [A COMPLETAR]')
    const res = await sign(req({ declaration_accepted: true }), ctx)
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.error).toBe('incomplete_draft')
    expect(body.markers_found.length).toBeGreaterThanOrEqual(2)
    expect(status()).toBe('signature_checkpoint')
    expect(db.rows('demand_signatures')).toHaveLength(0)
    expect(db.rows('audit_logs').some((a) => a.action === 'demand_sign_blocked_incomplete')).toBe(true)
  })

  it('texto limpo assina normalmente (200)', async () => {
    as(U.reviewer); put('signature_checkpoint')
    await seedVersion('Dá-se à causa o valor de R$ 100,00 (cem reais).\nSão Paulo, 28 de novembro de 2026.')
    const res = await sign(req({ declaration_accepted: true }), ctx)
    expect(res.status).toBe(200)
    expect(status()).toBe('finalized')
    expect(db.rows('demand_signatures')).toHaveLength(1)
  })
})

describe('cerco no banco (regra emulada, igual ao trigger v2_0b)', () => {
  it('finalizar sem assinatura é recusado, mesmo por chave de serviço', async () => {
    const r = await db.from('demands').update({ status: 'finalized' }).eq('id', DEMAND).select('id')
    expect(r.error?.message).toMatch(/assinatura/)
    expect(status()).toBe('received')
  })
  it('download final com status finalizado mas SEM assinatura é 403', async () => {
    as(U.assistant); put('finalized')
    expect((await downloadFinal(req(), ctx)).status).toBe(403)
  })
  it('assinatura é imutável e quem não é revisor não consegue inseri-la', async () => {
    const bad = await db.from('demand_signatures').insert({
      demand_id: DEMAND, organization_id: ORG, delivery_id: uid(), signed_by: U.assistant, signature_declaration: 'x', oab_validated_at: 'now',
    })
    expect(bad.error?.message).toMatch(/Revisor/)
    const ok = await db.from('demand_signatures').insert({
      demand_id: DEMAND, organization_id: ORG, delivery_id: uid(), signed_by: U.reviewer, signature_declaration: 'x', oab_validated_at: 'now',
    })
    expect(ok.error).toBeNull()
    expect((await db.from('demand_signatures').update({ signature_declaration: 'y' }).eq('demand_id', DEMAND)).error?.message).toMatch(/imutável/)
    expect((await db.from('demand_signatures').delete().eq('demand_id', DEMAND)).error?.message).toMatch(/apagada/)
  })
})

describe('bloqueio sem OAB nas rotas', () => {
  const nova = {
    title: 'Contestação', demand_type: 'petition', area_of_law: 'civil', urgency: 'medium',
    objective: 'Contestar', facts: 'Fatos', strategic_notes: null,
  }
  const demandsCount = () => db.rows('demands').length

  it('POST /api/demandas: advogado sem UF da OAB recebe 403 com a mensagem de cadastro e nada é gravado', async () => {
    as(U.noOab)
    const before = demandsCount()
    const res = await createDemand(req({ organization_id: ORG, ...nova }))
    expect(res.status).toBe(403)
    expect((await res.json()).error).toBe('Cadastre seu número de OAB em Perfil antes de abrir demandas.')
    expect(demandsCount()).toBe(before)
  })

  it('POST /api/demandas: dono do escritório sem OAB também recebe 403', async () => {
    as(U.owner)
    expect((await createDemand(req({ organization_id: ORG, ...nova }))).status).toBe(403)
  })

  it('POST /api/demandas: advogado com OAB e assistente sem OAB abrem a demanda (status received, created_by = quem abriu)', async () => {
    as(U.reviewer)
    let res = await createDemand(req({ organization_id: ORG, ...nova }))
    expect(res.status).toBe(200)
    let body = await res.json()
    expect(db.rows('demands').find((d) => d.id === body.demand.id)).toMatchObject({ status: 'received', created_by: U.reviewer, organization_id: ORG })
    as(U.assistant)
    res = await createDemand(req({ organization_id: ORG, ...nova }))
    expect(res.status).toBe(200)
    body = await res.json()
    expect(db.rows('demands').find((d) => d.id === body.demand.id)).toMatchObject({ created_by: U.assistant })
  })

  it('POST /api/demandas: sem login 401; outro escritório 403; corpo incompleto 400', async () => {
    as(null)
    expect((await createDemand(req({ organization_id: ORG, ...nova }))).status).toBe(401)
    as(U.outsider)
    expect((await createDemand(req({ organization_id: ORG, ...nova }))).status).toBe(403)
    as(U.reviewer)
    expect((await createDemand(req({ organization_id: ORG, title: 'x' }))).status).toBe(400)
  })

  it('forward_to_reviewer: advogado sem OAB 403 e a demanda não muda; assistente segue encaminhando', async () => {
    put('in_supervision')
    db.rows('deliveries').push({ id: uid(), demand_id: DEMAND, version_no: 1 })
    as(U.noOab)
    const res = await forward(req(), ctx)
    expect(res.status).toBe(403)
    expect((await res.json()).error).toMatch(/OAB/)
    expect(status()).toBe('in_supervision')
    as(U.assistant)
    expect((await forward(req(), ctx)).status).toBe(200)
    expect(status()).toBe('in_lawyer_review')
  })

  it('sign: revisor sem OAB 403, sem assinatura gravada', async () => {
    put('signature_checkpoint')
    db.rows('deliveries').push({ id: uid(), demand_id: DEMAND, version_no: 1 })
    as(U.noOab)
    const res = await sign(req({ declaration_accepted: true }), ctx)
    expect(res.status).toBe(403)
    expect((await res.json()).error).toMatch(/OAB/)
    expect(status()).toBe('signature_checkpoint')
    expect(db.rows('demand_signatures')).toHaveLength(0)
  })
})
