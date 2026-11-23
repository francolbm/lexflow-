// Agente Produtor: gera o rascunho (briefing -> minuta) ou aplica o ajuste pedido pelo revisor.
// Extraído das rotas /api/ai/* para servir ao assistente do escritório (v2) e ao Modo Suporte.
import { generateWithClaudeDetailed, TRUNCATION_NOTICE } from '@/lib/ai/claude'
import { extractSupportFilesText } from '@/lib/ai/extract-text'
import type { createServiceClient } from '@/lib/supabase/server'

type Db = ReturnType<typeof createServiceClient>

export const DRAFT_SYSTEM_PROMPT = `Você é um assistente jurídico especializado em produzir minutas para advogados brasileiros.
Gere um documento jurídico completo, formal e tecnicamente correto com base no briefing fornecido.
O texto será revisado por um advogado antes de qualquer entrega ao cliente — produza o melhor rascunho possível,
mas não inclua avisos sobre ser uma IA nem disclaimers dentro do próprio documento.`

export const ADJUST_SYSTEM_PROMPT = `Você é um assistente jurídico especializado em revisar minutas para advogados brasileiros.
Você receberá uma minuta existente e um pedido de ajuste feito pelo advogado responsável.
Aplique os ajustes solicitados e devolva o documento completo já revisado, mantendo a estrutura
e a formalidade jurídica do texto original. Não inclua comentários sobre as alterações feitas,
apenas o texto final do documento.`

/** Formata o mapa estruturado do Leitor de Processo como bloco de texto para o prompt. */
export function formatProcessMapForPrompt(map: any): string {
  if (!map || typeof map !== 'object') return ''
  const lines: string[] = []

  const id = map.identificacao
  if (id && (id.numero || id.tribunal || id.classe || id.valorCausa)) {
    lines.push('## Identificação do processo')
    if (id.numero) lines.push(`- Número: ${id.numero}`)
    if (id.tribunal) lines.push(`- Tribunal: ${id.tribunal}`)
    if (id.vara) lines.push(`- Vara: ${id.vara}`)
    if (id.classe) lines.push(`- Classe: ${id.classe}`)
    if (id.valorCausa) lines.push(`- Valor da causa: ${id.valorCausa}`)
    if (map.faseAtual) lines.push(`- Fase atual: ${map.faseAtual}`)
    lines.push('')
  }
  if (Array.isArray(map.partes) && map.partes.length) {
    lines.push('## Partes')
    for (const p of map.partes) {
      const adv = Array.isArray(p.advogados) && p.advogados.length ? ` (adv: ${p.advogados.join('; ')})` : ''
      const doc = p.cpfCnpj ? ` [${p.cpfCnpj}]` : ''
      lines.push(`- ${p.tipo}: ${p.nome}${doc}${adv}`)
    }
    lines.push('')
  }
  if (Array.isArray(map.linhaDoTempo) && map.linhaDoTempo.length) {
    lines.push('## Linha do tempo')
    for (const e of map.linhaDoTempo) {
      const data = e.data ? `${e.data} — ` : ''
      const pg = e.paginaRef ? ` (p. ${e.paginaRef})` : ''
      lines.push(`- ${data}${e.tipo}: ${e.resumo}${pg}`)
    }
    lines.push('')
  }
  if (Array.isArray(map.decisoes) && map.decisoes.length) {
    lines.push('## Decisões')
    for (const d of map.decisoes) {
      const data = d.data ? `${d.data} — ` : ''
      const orgao = d.orgao ? `${d.orgao}: ` : ''
      lines.push(`- ${data}${orgao}${d.tipo}: ${d.resumo}`)
      if (d.dispositivo) lines.push(`  Dispositivo: ${d.dispositivo}`)
    }
    lines.push('')
  }
  if (Array.isArray(map.valores) && map.valores.length) {
    lines.push('## Valores')
    for (const v of map.valores) lines.push(`- ${v.descricao}: ${v.valor}`)
    lines.push('')
  }
  if (Array.isArray(map.teses) && map.teses.length) {
    lines.push('## Teses das partes')
    for (const t of map.teses) lines.push(`- (${t.parte}) ${t.tese}`)
    lines.push('')
  }
  if (Array.isArray(map.precedentes) && map.precedentes.length) {
    lines.push('## Precedentes citados')
    for (const p of map.precedentes) lines.push(`- ${p.referencia}: ${p.resumo}`)
    lines.push('')
  }
  if (Array.isArray(map.proximosAtos) && map.proximosAtos.length) {
    lines.push('## Próximos atos previstos')
    for (const a of map.proximosAtos) lines.push(`- ${a}`)
    lines.push('')
  }
  return lines.join('\n').trim()
}

export interface ProduceResult { deliveryId: string; versionNo: number; text: string; truncated: boolean }

/** Grava a nova versão (entrega interna, visible_to_client=false) + arquivo + audit_log. */
async function saveVersion(
  db: Db, demand: { id: string; organization_id: string }, userId: string, versionNo: number,
  text: string, truncated: boolean, noteBase: string, audit: { action: string; previous?: Record<string, unknown>; extra: Record<string, unknown> },
): Promise<string> {
  const { data: delivery, error } = await db.from('deliveries').insert({
    demand_id: demand.id, organization_id: demand.organization_id, version_no: versionNo, delivered_by: userId,
    notes: truncated ? `${noteBase} — ⚠ TEXTO TRUNCADO (limite de tokens), requer atenção na supervisão` : noteBase,
    visible_to_client: false, generated_by_ai: true,
  }).select().single()
  if (error || !delivery) throw new Error('Erro ao registrar entrega: ' + (error?.message || 'erro desconhecido'))

  const filePath = `${demand.organization_id}/deliveries/${demand.id}/${versionNo}-rascunho-ia.txt`
  const { error: upErr } = await db.storage.from('delivery-files').upload(filePath, text, { contentType: 'text/plain' })
  if (upErr) {
    await db.from('deliveries').delete().eq('id', delivery.id) // não deixa versão sem arquivo
    throw new Error('Erro ao salvar o arquivo do rascunho: ' + upErr.message)
  }
  await db.from('delivery_files').insert({
    delivery_id: delivery.id, organization_id: demand.organization_id, uploaded_by: userId, bucket_name: 'delivery-files',
    storage_path: filePath, original_name: `rascunho-ia-v${versionNo}.txt`, mime_type: 'text/plain',
  })
  await db.from('audit_logs').insert({
    organization_id: demand.organization_id, user_id: userId, action: audit.action, entity: 'deliveries', entity_id: delivery.id,
    ...(audit.previous ? { previous_data: audit.previous } : {}),
    new_data: { demand_id: demand.id, version_no: versionNo, model: 'claude-sonnet-5', was_truncated: truncated, ...audit.extra },
  })
  return delivery.id
}

/** Primeira geração (ou regeração) a partir do briefing. */
export async function produceInitialDraft(db: Db, demandId: string, userId: string): Promise<ProduceResult> {
  const { data: demand, error } = await db.from('demands').select('*').eq('id', demandId).single()
  if (error || !demand) throw new Error('Demanda não encontrada')

  const { data: demandFiles } = await db.from('demand_files')
    .select('original_name, storage_path, bucket_name, mime_type').eq('demand_id', demandId)
  const supportFilesContent = await extractSupportFilesText(db, demandFiles || [])

  const userPrompt = `Tipo de documento: ${demand.demand_type}
Área do direito: ${demand.area_of_law}
Título: ${demand.title}

Objetivo:
${demand.objective || 'Não informado'}

Fatos e contexto:
${demand.facts || 'Não informado'}

Notas estratégicas do advogado:
${demand.strategic_notes || 'Nenhuma'}

Conteúdo dos arquivos de apoio anexados pelo escritório:
${supportFilesContent}

Gere a minuta completa para este documento.`

  const { data: reading } = await db.from('process_readings').select('map_json')
    .eq('demand_id', demandId).eq('status', 'ready').order('created_at', { ascending: false }).limit(1).maybeSingle()
  const processMapBlock = reading?.map_json
    ? `\n\nMAPA ESTRUTURADO DO PROCESSO (extraído por IA da cópia integral — use como fonte primária de fatos, números e datas):\n${formatProcessMapForPrompt(reading.map_json)}\n`
    : ''

  const ai = await generateWithClaudeDetailed(DRAFT_SYSTEM_PROMPT, userPrompt + processMapBlock)
  const text = ai.truncated ? ai.text + TRUNCATION_NOTICE : ai.text

  const { count } = await db.from('deliveries').select('id', { count: 'exact', head: true }).eq('demand_id', demandId)
  const versionNo = (count || 0) + 1
  const deliveryId = await saveVersion(db, demand, userId, versionNo, text, ai.truncated,
    'Rascunho gerado por IA — aguardando supervisão do assistente',
    { action: 'ai_generate_draft', extra: { used_process_map: !!reading?.map_json } })
  return { deliveryId, versionNo, text, truncated: ai.truncated }
}

/** Aplica o ajuste pedido pelo revisor (demands.adjustment_notes) sobre a última versão. */
export async function produceAdjustment(db: Db, demandId: string, userId: string): Promise<ProduceResult> {
  const { data: demand, error } = await db.from('demands').select('*').eq('id', demandId).single()
  if (error || !demand) throw new Error('Demanda não encontrada')
  if (!demand.adjustment_notes) throw new Error('Esta demanda não possui notas de ajuste')

  const { data: last } = await db.from('deliveries').select('*, delivery_files(*)')
    .eq('demand_id', demandId).order('version_no', { ascending: false }).limit(1).single()
  if (!last || !last.delivery_files?.length) throw new Error('Nenhuma versão anterior encontrada para ajustar')

  const lastFile = last.delivery_files[0]
  const { data: blob, error: dlErr } = await db.storage.from(lastFile.bucket_name).download(lastFile.storage_path)
  if (dlErr || !blob) throw new Error('Erro ao baixar versão anterior: ' + dlErr?.message)
  const previousText = await blob.text()

  const userPrompt = `Minuta atual (versão ${last.version_no}):

${previousText}

---

Ajuste solicitado pelo advogado revisor:
${demand.adjustment_notes}

Devolva o documento completo com o ajuste aplicado.`

  const ai = await generateWithClaudeDetailed(ADJUST_SYSTEM_PROMPT, userPrompt)
  const text = ai.truncated ? ai.text + TRUNCATION_NOTICE : ai.text
  const versionNo = last.version_no + 1
  const deliveryId = await saveVersion(db, demand, userId, versionNo, text, ai.truncated,
    'Ajuste aplicado por IA — aguardando supervisão do assistente',
    { action: 'ai_apply_adjustment', previous: { previous_version: last.version_no }, extra: {} })
  return { deliveryId, versionNo, text, truncated: ai.truncated }
}
