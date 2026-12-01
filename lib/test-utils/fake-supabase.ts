// Supabase em memória para testar as rotas do ciclo da demanda (sem rede, sem produção).
// Cobre só o que as rotas usam: select/insert/update/delete com eq/in/order/limit/single/maybeSingle e storage.
// Os gatilhos do banco (v2_0b) são EMULADOS em `rules` para provar que as rotas respeitam o cerco; os gatilhos reais
// foram exercitados em produção com BEGIN/ROLLBACK (23/11/2026).
type Row = Record<string, any>
type Result = { data: any; error: { message: string } | null; count?: number | null }

let seq = 0
export const uid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`

export class FakeDb {
  tables: Record<string, Row[]> = {}
  files: Record<string, string> = {}

  constructor(seed: Record<string, Row[]> = {}) {
    for (const [t, rows] of Object.entries(seed)) this.tables[t] = rows.map((r) => ({ ...r }))
  }

  rows(t: string): Row[] { return (this.tables[t] ??= []) }
  from(t: string) { return new Query(this, t) }

  /** Emulação dos triggers v2_0b. Lança Error para simular check_violation do banco. */
  rules(table: string, op: 'insert' | 'update' | 'delete', next: Row, prev?: Row) {
    if (table === 'demand_signatures' && op === 'insert') {
      const m = this.rows('organization_members').find((x) => x.organization_id === next.organization_id && x.user_id === next.signed_by && x.status === 'active' && x.is_reviewer)
      if (!m) throw new Error('Somente um Advogado Revisor da organização pode assinar.')
      if (!String(next.signature_declaration ?? '').trim()) throw new Error('Declaração de revisão é obrigatória.')
      if (this.rows('demand_signatures').some((s) => s.demand_id === next.demand_id)) throw new Error('duplicate key (demand_id)')
    }
    if (table === 'demand_signatures' && op === 'update') throw new Error('Assinatura é imutável.')
    if (table === 'demand_signatures' && op === 'delete') throw new Error('Assinatura não pode ser apagada diretamente.')
    if (table === 'demands' && op === 'update' && next.status === 'finalized' && prev?.status !== 'finalized') {
      if (!this.rows('demand_signatures').some((s) => s.demand_id === next.id)) {
        throw new Error('A demanda só pode ser finalizada após a assinatura do Advogado Revisor.')
      }
    }
  }

  storage = {
    from: (bucket: string) => ({
      upload: async (path: string, body: unknown) => {
        this.files[`${bucket}/${path}`] = typeof body === 'string' ? body : String(body)
        return { data: { path }, error: null }
      },
      download: async (path: string) => {
        const t = this.files[`${bucket}/${path}`]
        return t === undefined
          ? { data: null, error: { message: 'not found' } }
          : { data: { text: async () => t }, error: null }
      },
      createSignedUrl: async (path: string) => ({ data: { signedUrl: `https://storage.test/signed/${bucket}/${path}` }, error: null }),
    }),
  }
}

class Query implements PromiseLike<Result> {
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select'
  private filters: ((r: Row) => boolean)[] = []
  private payload: any
  private returning = false
  private mode: 'many' | 'single' | 'maybe' = 'many'
  private head = false
  private wantCount = false
  private orderBy: { col: string; asc: boolean } | null = null
  private max: number | null = null
  private cols = ''

  constructor(private db: FakeDb, private table: string) {}

  select(cols?: string, opts?: { count?: string; head?: boolean }) {
    this.cols = cols ?? ''
    if (this.op === 'select') {
      this.wantCount = !!opts?.count
      this.head = !!opts?.head
    } else this.returning = true
    return this
  }
  insert(p: Row | Row[]) { this.op = 'insert'; this.payload = p; return this }
  update(p: Row) { this.op = 'update'; this.payload = p; return this }
  delete() { this.op = 'delete'; return this }
  eq(col: string, val: unknown) { this.filters.push((r) => r[col] === val); return this }
  in(col: string, vals: unknown[]) { this.filters.push((r) => vals.includes(r[col])); return this }
  gte(col: string, val: unknown) { this.filters.push((r) => r[col] >= val); return this }
  lt(col: string, val: unknown) { this.filters.push((r) => r[col] < val); return this }
  order(col: string, o?: { ascending?: boolean }) { this.orderBy = { col, asc: o?.ascending !== false }; return this }
  limit(n: number) { this.max = n; return this }
  single() { this.mode = 'single'; return this }
  maybeSingle() { this.mode = 'maybe'; return this }

  private run(): Result {
    const rows = this.db.rows(this.table)
    const match = () => rows.filter((r) => this.filters.every((f) => f(r)))
    try {
      if (this.op === 'insert') {
        const list = (Array.isArray(this.payload) ? this.payload : [this.payload]).map((p: Row) => ({
          id: uid(), created_at: new Date().toISOString(), ...p,
        }))
        for (const row of list) { this.db.rules(this.table, 'insert', row); rows.push(row) }
        return this.shape(this.returning ? list : [])
      }
      if (this.op === 'update') {
        const hit = match()
        for (const r of hit) {
          const next = { ...r, ...this.payload }
          this.db.rules(this.table, 'update', next, r)
          Object.assign(r, this.payload)
        }
        return this.shape(this.returning ? hit : [])
      }
      if (this.op === 'delete') {
        const hit = match()
        for (const r of hit) this.db.rules(this.table, 'delete', r)
        this.db.tables[this.table] = rows.filter((r) => !hit.includes(r))
        return this.shape([])
      }
      let out = match()
      if (this.orderBy) {
        const { col, asc } = this.orderBy
        out = [...out].sort((a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (asc ? 1 : -1))
      }
      if (this.max != null) out = out.slice(0, this.max)
      // relação embutida mínima usada pelas rotas: deliveries -> delivery_files(*)
      if (this.table === 'deliveries' && this.cols.includes('delivery_files(')) {
        out = out.map((d) => ({ ...d, delivery_files: this.db.rows('delivery_files').filter((f) => f.delivery_id === d.id) }))
      }
      const res = this.shape(out)
      if (this.wantCount) res.count = match().length
      if (this.head) res.data = null
      return res
    } catch (e) {
      return { data: null, error: { message: e instanceof Error ? e.message : String(e) } }
    }
  }

  private shape(list: Row[]): Result {
    if (this.mode === 'single') return list.length === 1 ? { data: list[0], error: null } : { data: null, error: { message: 'no rows' } }
    if (this.mode === 'maybe') return { data: list[0] ?? null, error: null }
    return { data: list, error: null }
  }

  then<R1 = Result, R2 = never>(ok?: ((v: Result) => R1 | PromiseLike<R1>) | null, ko?: ((e: unknown) => R2 | PromiseLike<R2>) | null) {
    return Promise.resolve(this.run()).then(ok, ko)
  }
}
