import { Document, Page, Text, View, StyleSheet, Image } from '@react-pdf/renderer'
import type { ClienteRow } from '@/lib/clientes'
import type { DemandStatus } from '@/lib/types'

export interface OrgVisual {
  nomeFantasia: string         // nome_fantasia_pdf ?? organizations.name
  corPrimaria: string          // '#RRGGBB'; fallback '#0a192f'
  logoDataUri: string | null   // data URI do logo quando houver; null = só o nome
}

export interface OrgFooter {
  nome: string                       // razão social quando houver, senão organizations.name
  cnpjFormatado: string | null       // 'XX.XXX.XXX/XXXX-XX' ou null
  telefoneFormatado: string | null   // '(XX) XXXXX-XXXX' ou null
  enderecoInline: string | null      // 'logradouro, nº · complemento · bairro · cidade/UF · CEP XXXXX-XXX' ou null
}

export interface RelatorioDemand {
  id: string
  title: string
  status: DemandStatus | string
  created_at: string
}

export interface RelatorioKpis {
  total: number
  porStatus: Record<string, number>
  ultimaAtividade: string | null
}

export function buildStyles(cor: string) {
  return StyleSheet.create({
    page: { padding: 40, fontSize: 10, fontFamily: 'Helvetica', color: '#1f2937' },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 2, borderBottomColor: cor, paddingBottom: 10, marginBottom: 20 },
    orgName: { fontSize: 16, fontWeight: 'bold', color: cor },
    sectionTitle: { fontSize: 12, fontWeight: 'bold', color: cor, marginTop: 14, marginBottom: 6 },
    row: { flexDirection: 'row', marginBottom: 2 },
    label: { width: 110, color: '#6b7280' },
    value: { flex: 1 },
    kpiRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, marginBottom: 8 },
    kpiCard: { flex: 1, padding: 10, marginHorizontal: 3, backgroundColor: '#f3f4f6', borderRadius: 4 },
    kpiLabel: { fontSize: 8, color: '#6b7280' },
    kpiValue: { fontSize: 14, fontWeight: 'bold', color: cor, marginTop: 2 },
    tableHeader: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: cor, paddingBottom: 4, marginTop: 10, fontWeight: 'bold', color: cor },
    tableRow: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: '#e5e7eb', paddingVertical: 4 },
    cellTitle: { flex: 3 },
    cellStatus: { flex: 1 },
    cellDate: { flex: 1, textAlign: 'right' },
    footer: { position: 'absolute', bottom: 24, left: 40, right: 40, borderTopWidth: 1, borderTopColor: '#e5e7eb', paddingTop: 6, fontSize: 8, color: '#9ca3af', textAlign: 'center' },
    footerLine1: { fontSize: 8, color: '#374151', marginBottom: 2 },
    footerLine2: { fontSize: 7, color: '#6b7280', marginBottom: 2 },
    footerLine3: { fontSize: 7, color: '#9ca3af' },
    logo: { width: 50, height: 50 },
  })
}

const STATUS_LABEL: Record<string, string> = {
  received: 'Recebida',
  in_ai_production: 'Produção IA',
  in_supervision: 'Supervisão',
  in_lawyer_review: 'Revisão advogado',
  signature_checkpoint: 'Aguardando assinatura',
  adjustments_requested: 'Ajustes pedidos',
  finalized: 'Finalizada',
  archived: 'Arquivada',
  deletion_requested: 'Exclusão solicitada',
}

function formatDateBR(iso: string | null | undefined) {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
}

export function RelatorioCliente({
  cliente, demands, kpis, orgVisual, orgFooter,
}: {
  cliente: ClienteRow
  demands: RelatorioDemand[]
  kpis: RelatorioKpis
  orgVisual: OrgVisual
  orgFooter?: OrgFooter
}) {
  const cor = /^#[0-9a-fA-F]{6}$/.test(orgVisual.corPrimaria) ? orgVisual.corPrimaria : '#0a192f'
  const styles = buildStyles(cor)
  const finalizadas = kpis.porStatus['finalized'] ?? 0
  const emAndamento = kpis.total - finalizadas

  return (
    <Document>
      <Page size='A4' style={styles.page}>
        <View style={styles.header} fixed>
          <View><Text style={styles.orgName}>{orgVisual.nomeFantasia}</Text></View>
          {orgVisual.logoDataUri && <Image src={orgVisual.logoDataUri} style={styles.logo} />}
        </View>

        <Text style={{ fontSize: 14, fontWeight: 'bold', marginBottom: 6 }}>Relatório do cliente</Text>
        <Text style={{ color: '#6b7280', marginBottom: 12 }}>Gerado em {formatDateBR(new Date().toISOString())}</Text>

        <Text style={styles.sectionTitle}>Dados do cliente</Text>
        <View style={styles.row}><Text style={styles.label}>Nome:</Text><Text style={styles.value}>{cliente.nome}</Text></View>
        <View style={styles.row}><Text style={styles.label}>{cliente.tipo_pessoa === 'PF' ? 'CPF' : 'CNPJ'}:</Text><Text style={styles.value}>{cliente.cpf_ou_cnpj_formatado ?? cliente.cpf_ou_cnpj}</Text></View>
        {cliente.email && <View style={styles.row}><Text style={styles.label}>E-mail:</Text><Text style={styles.value}>{cliente.email}</Text></View>}
        {cliente.telefone && <View style={styles.row}><Text style={styles.label}>Telefone:</Text><Text style={styles.value}>{cliente.telefone}</Text></View>}
        {cliente.endereco_completo && <View style={styles.row}><Text style={styles.label}>Endereço:</Text><Text style={styles.value}>{cliente.endereco_completo}</Text></View>}
        <View style={styles.row}><Text style={styles.label}>Status:</Text><Text style={styles.value}>{cliente.status}</Text></View>

        <Text style={styles.sectionTitle}>Resumo das demandas</Text>
        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}><Text style={styles.kpiLabel}>Total</Text><Text style={styles.kpiValue}>{kpis.total}</Text></View>
          <View style={styles.kpiCard}><Text style={styles.kpiLabel}>Em andamento</Text><Text style={styles.kpiValue}>{emAndamento}</Text></View>
          <View style={styles.kpiCard}><Text style={styles.kpiLabel}>Finalizadas</Text><Text style={styles.kpiValue}>{finalizadas}</Text></View>
          <View style={styles.kpiCard}><Text style={styles.kpiLabel}>Última atividade</Text><Text style={styles.kpiValue}>{formatDateBR(kpis.ultimaAtividade)}</Text></View>
        </View>

        <Text style={styles.sectionTitle}>Demandas</Text>
        {demands.length === 0 ? (
          <Text style={{ color: '#9ca3af', fontStyle: 'italic' }}>Nenhuma demanda vinculada.</Text>
        ) : (
          <View>
            <View style={styles.tableHeader}>
              <Text style={styles.cellTitle}>Título</Text>
              <Text style={styles.cellStatus}>Status</Text>
              <Text style={styles.cellDate}>Aberta em</Text>
            </View>
            {demands.map((d) => (
              <View key={d.id} style={styles.tableRow}>
                <Text style={styles.cellTitle}>{d.title}</Text>
                <Text style={styles.cellStatus}>{STATUS_LABEL[d.status] ?? d.status}</Text>
                <Text style={styles.cellDate}>{formatDateBR(d.created_at)}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.footer} fixed>
          {orgFooter && (() => {
            const linha1Parts = [
              orgFooter.nome,
              orgFooter.cnpjFormatado && `CNPJ ${orgFooter.cnpjFormatado}`,
              orgFooter.telefoneFormatado && `Tel ${orgFooter.telefoneFormatado}`,
            ].filter(Boolean) as string[]
            return (
              <>
                {linha1Parts.length > 0 && <Text style={styles.footerLine1}>{linha1Parts.join(' · ')}</Text>}
                {orgFooter.enderecoInline && <Text style={styles.footerLine2}>{orgFooter.enderecoInline}</Text>}
              </>
            )
          })()}
          <Text style={styles.footerLine3} render={({ pageNumber, totalPages }) => `Gerado por PennaJus · pennajus.com · ${pageNumber}/${totalPages}`} />
        </View>
      </Page>
    </Document>
  )
}
