import type { SupabaseClient } from '@supabase/supabase-js'
import type { ClosingData } from './autofill-closing'

// Monta os dados pro autofill a partir do contexto da demanda:
// - city/UF: do endereço do escritório
// - advogado: primeiro tenta quem criou a demanda; se não tiver OAB, cai pro titular;
//   se nenhum tiver OAB, deixa null (placeholder original preservado).
// - dateISO: data atual no fuso de São Paulo (default pt-BR).

export async function loadClosingDataFromDemand(
  db: SupabaseClient,
  demand: { organization_id: string; created_by: string | null },
): Promise<ClosingData> {
  const [{ data: end }, { data: org }] = await Promise.all([
    db.from('endereco').select('cidade, estado').eq('organization_id', demand.organization_id).maybeSingle(),
    db.from('organizations').select('owner_user_id').eq('id', demand.organization_id).maybeSingle(),
  ])

  const city = typeof end?.cidade === 'string' && end.cidade.length > 0 ? end.cidade : null
  const uf = typeof end?.estado === 'string' && end.estado.length > 0 ? end.estado : null
  const cityUf = city ? (uf ? `${city}/${uf}` : city) : null

  const candidates = [demand.created_by, org?.owner_user_id ?? null].filter((x): x is string => typeof x === 'string' && x.length > 0)

  let advogado: ClosingData['advogado'] = null
  for (const userId of candidates) {
    const { data: p } = await db.from('profiles')
      .select('full_name, oab_number, oab_uf').eq('id', userId).maybeSingle()
    if (p && typeof p.full_name === 'string' && p.full_name.length > 0 &&
        typeof p.oab_number === 'string' && p.oab_number.length > 0 &&
        typeof p.oab_uf === 'string' && p.oab_uf.length > 0) {
      advogado = { fullName: p.full_name, oabNumber: p.oab_number, oabUf: p.oab_uf }
      break
    }
  }

  return { cityUf, dateISO: todayISOSaoPaulo(), advogado }
}

// Data de hoje no fuso de São Paulo em formato yyyy-MM-dd.
export function todayISOSaoPaulo(now: Date = new Date()): string {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
  return fmt.format(now)
}
