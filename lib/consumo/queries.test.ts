import { describe, it, expect } from 'vitest'
import { FakeDb, uid } from '@/lib/test-utils/fake-supabase'
import { fetchUsageEvents } from './queries'

const orgA = '11111111-1111-4111-8111-111111111111'
const orgB = '22222222-2222-4222-8222-222222222222'

const makeRow = (over: Record<string, unknown> = {}) => ({
  id: uid(),
  organization_id: orgA,
  user_id: uid(),
  action: 'ai_generate_draft',
  entity: 'deliveries',
  entity_id: uid(),
  created_at: '2026-12-01T12:00:00.000Z',
  new_data: {
    demand_id: uid(), model: 'claude-sonnet-5',
    usage: { input_tokens: 1000, output_tokens: 500, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
  },
  ...over,
})

describe('fetchUsageEvents', () => {
  it('retorna só rows com action ai_* dentro do range', async () => {
    const db = new FakeDb({
      audit_logs: [
        makeRow({ action: 'ai_generate_draft', created_at: '2026-12-01T12:00:00.000Z' }),
        makeRow({ action: 'ai_apply_adjustment', created_at: '2026-12-02T12:00:00.000Z' }),
        makeRow({ action: 'ai_read_process', created_at: '2026-12-03T12:00:00.000Z' }),
        makeRow({ action: 'demand_request_adjustment', created_at: '2026-12-02T12:00:00.000Z' }),
        makeRow({ action: 'ai_generate_draft', created_at: '2026-11-01T12:00:00.000Z' }), // fora do range
      ],
    })
    const events = await fetchUsageEvents(db as never, {
      from: new Date('2026-12-01T00:00:00.000Z'),
      to: new Date('2027-01-01T00:00:00.000Z'),
    })
    expect(events).toHaveLength(3)
    expect(events.map((e) => e.action).sort()).toEqual(['ai_apply_adjustment', 'ai_generate_draft', 'ai_read_process'])
  })

  it('normaliza usage ausente para zeros (linhas pré-Task #25 passo 1)', async () => {
    const db = new FakeDb({
      audit_logs: [
        makeRow({ new_data: { demand_id: uid(), model: 'claude-sonnet-5' } }), // sem usage
        makeRow({ new_data: {} }), // sem nada relevante
      ],
    })
    const events = await fetchUsageEvents(db as never, {
      from: new Date('2026-12-01T00:00:00.000Z'),
      to: new Date('2027-01-01T00:00:00.000Z'),
    })
    expect(events).toHaveLength(2)
    expect(events[0].usage).toEqual({ input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 })
    expect(events[1].model).toBe('claude-sonnet-5') // fallback quando ausente
  })

  it('filtra por organization_id quando orgId é passado', async () => {
    const db = new FakeDb({
      audit_logs: [
        makeRow({ organization_id: orgA }),
        makeRow({ organization_id: orgB }),
      ],
    })
    const events = await fetchUsageEvents(db as never, {
      from: new Date('2026-12-01T00:00:00.000Z'),
      to: new Date('2027-01-01T00:00:00.000Z'),
      orgId: orgA,
    })
    expect(events).toHaveLength(1)
    expect(events[0].organization_id).toBe(orgA)
  })

  it('retorna array vazio quando não há eventos no range', async () => {
    const db = new FakeDb({ audit_logs: [] })
    const events = await fetchUsageEvents(db as never, {
      from: new Date('2026-12-01T00:00:00.000Z'),
      to: new Date('2027-01-01T00:00:00.000Z'),
    })
    expect(events).toEqual([])
  })
})
