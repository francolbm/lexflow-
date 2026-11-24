// Regressão do bug de 23/11/2026: `deliveries` tem DOIS vínculos com `profiles` (delivered_by e approved_by).
// Um select com `profiles(...)` sem a chave explícita dá PGRST201 ("more than one relationship") e a lista de versões vem null.
import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(__dirname, '..')
const SKIP = new Set(['node_modules', '.next', '.git', 'db', '_to_delete'])

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p)
  }
  return out
}

/** Todos os selects de deliveries com um embed ambíguo `profiles(` (sem `!fk`). */
export function ambiguousDeliveriesEmbeds(src: string): string[] {
  const re = /\.from\(\s*['"]deliveries['"]\s*\)\s*\.select\(\s*(['"`])([\s\S]*?)\1/g
  const bad: string[] = []
  for (let m = re.exec(src); m; m = re.exec(src)) if (/(^|[\s,(])profiles\s*\(/.test(m[2])) bad.push(m[2])
  return bad
}

describe('select em deliveries não usa embed ambíguo de profiles', () => {
  it('o detector pega o padrão com defeito e aceita a chave explícita (controle positivo)', () => {
    expect(ambiguousDeliveriesEmbeds(`supabase.from('deliveries').select('*, delivery_files(*), profiles(full_name)')`)).toHaveLength(1)
    expect(ambiguousDeliveriesEmbeds(`supabase\n  .from('deliveries')\n  .select("*, profiles (full_name)")`)).toHaveLength(1)
    expect(ambiguousDeliveriesEmbeds(`supabase.from('deliveries').select('*, delivery_files(*), profiles!deliveries_delivered_by_fkey(full_name)')`)).toHaveLength(0)
    expect(ambiguousDeliveriesEmbeds(`db.from('comments').select('*, profiles(full_name)')`)).toHaveLength(0)
  })

  it('nenhum arquivo do app/components/lib tem o padrão com defeito', () => {
    const offenders = walk(ROOT).filter((f) => ambiguousDeliveriesEmbeds(readFileSync(f, 'utf8')).length > 0)
    expect(offenders.map((f) => f.replace(ROOT, ''))).toEqual([])
  })

  it('as telas que listam versões usam a FK explícita', () => {
    for (const rel of ['app/(advogado)/demandas/[id]/page.tsx', 'app/(admin)/admin/demandas/[id]/page.tsx']) {
      expect(readFileSync(join(ROOT, rel), 'utf8')).toContain('profiles!deliveries_delivered_by_fkey(full_name)')
    }
  })
})
