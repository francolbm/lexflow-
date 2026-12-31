// Guarda das Regras A+B (31/12/2026): antes de servir qualquer arquivo de delivery,
// consulta o format_version e valida as tags <documento>/[PENDENTE] quando aplicável.

import type { SupabaseClient } from '@supabase/supabase-js'
import { parseByFormatVersion, type ParsedAiOutput } from './document-tags'

export type DeliveryExportCheck =
  | { ok: true; formatVersion: 1; parsed: null }                // libera download bruto (legado)
  | { ok: true; formatVersion: 2; parsed: ParsedAiOutput }      // usa parsed.documento (filtrado)
  | { ok: false; status: 409; error: string }

export async function checkDeliveryForExport(
  db: SupabaseClient, deliveryId: string, fetchText: () => Promise<string>,
): Promise<DeliveryExportCheck> {
  const { data: delivery } = await db.from('deliveries')
    .select('format_version').eq('id', deliveryId).maybeSingle()
  const formatVersion = (delivery?.format_version ?? 1) as number

  if (formatVersion === 0) {
    return { ok: false, status: 409, error: 'Esta versão foi gerada em formato inválido (saída da IA sem tags <documento> após retry). Gere uma nova versão com o Jurista Treinador antes de exportar.' }
  }

  if (formatVersion === 1) {
    return { ok: true, formatVersion: 1, parsed: null }
  }

  // format_version === 2: parse e valida
  const text = await fetchText()
  const parsed = parseByFormatVersion(text, 2)

  if (!parsed.documento) {
    return { ok: false, status: 409, error: 'Esta versão não contém o bloco <documento> obrigatório. Gere uma nova versão com o Jurista Treinador antes de exportar.' }
  }
  if (parsed.pendentes > 0) {
    return { ok: false, status: 409, error: `Esta versão tem ${parsed.pendentes} marcador(es) [PENDENTE:] aguardando preenchimento. Use "Pedir ajuste" respondendo às perguntas antes de exportar.` }
  }

  return { ok: true, formatVersion: 2, parsed }
}
