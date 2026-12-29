// Papel exibido no perfil (profiles.role)
export type UserRole = 'advogado' | 'assistente' | 'operador' | 'admin' | 'jurista_treinador'

// profiles.role 'admin'/'operador' = equipe PennaJus (painel /admin), nunca cliente
export function isPlatformStaff(role: unknown): boolean {
  return role === 'admin' || role === 'operador'
}

// Jurista Treinador: staff PennaJus com visão global mas permissões RESTRITAS
// (lê demandas/deliveries, só escreve em training_feedback e training_models).
export function isLegalTrainer(role: unknown): boolean {
  return role === 'jurista_treinador'
}

// Quem acessa o painel /admin: staff pleno OU trainer.
export function canAccessAdminPanel(role: unknown): boolean {
  return isPlatformStaff(role) || isLegalTrainer(role)
}

// Papel dentro da organização (organization_members.role — enum app_role no banco).
// 'lawyer' = Advogado (abre e aprova), 'assistant' = Assistente (abre, não aprova),
// 'admin' = gestor do escritório, 'client' = cliente externo.
export type OrgRole = 'admin' | 'lawyer' | 'assistant' | 'client'

export type DemandStatus =
  | 'received'
  | 'in_triage'
  | 'awaiting_complement'
  | 'in_production'
  | 'in_internal_review'
  | 'delivered'
  | 'revision_requested'
  | 'finalized'
  | 'archived'
  | 'deletion_requested'
  // Modelo v2 (self-service): a IA produz, o assistente supervisiona, o revisor assina com cerco
  | 'in_ai_production'
  | 'in_supervision'
  | 'in_lawyer_review'
  | 'adjustments_requested'
  | 'signature_checkpoint'

export type DemandUrgency = 'low' | 'medium' | 'high' | 'urgent'

export interface Profile {
  id: string
  full_name: string
  email: string
  phone?: string
  role: UserRole
  oab_number?: string
  accepted_terms_at?: string
  created_at?: string
}

export interface Organization {
  id: string
  name: string
  slug: string
  owner_user_id: string
  created_at?: string
}

export interface OrganizationMember {
  id: string
  organization_id: string
  user_id: string
  role: string
  status: string
  created_at?: string
}

export interface Demand {
  id: string
  organization_id: string
  created_by: string
  assigned_lawyer_id?: string
  title: string
  demand_type: string
  area_of_law: string
  objective?: string
  facts?: string
  strategic_notes?: string
  urgency: DemandUrgency
  status: DemandStatus
  adjustment_notes?: string
  due_at?: string
  created_at?: string
  updated_at?: string
  profiles?: Profile
}

export interface DemandFile {
  id: string
  demand_id: string
  organization_id: string
  bucket_name: string
  storage_path: string
  original_name: string
  mime_type: string
  size_bytes: number
  created_at?: string
}

export interface Delivery {
  id: string
  demand_id: string
  organization_id: string
  version_no: number
  delivered_by: string
  notes?: string
  visible_to_client: boolean
  approved_at?: string
  approved_by?: string
  created_at?: string
  delivery_files?: DeliveryFile[]
  profiles?: Profile
}

export interface DeliveryFile {
  id: string
  delivery_id: string
  demand_id: string
  bucket_name: string
  storage_path: string
  original_name: string
  created_at?: string
}

export interface Comment {
  id: string
  demand_id: string
  organization_id: string
  author_user_id: string
  body: string
  internal_only: boolean
  created_at?: string
  profiles?: Profile
}

export interface Notification {
  id: string
  user_id: string
  organization_id?: string
  demand_id?: string
  type: string
  title: string
  message: string
  read: boolean
  created_at?: string
}

export interface DemandStatusHistory {
  id: string
  demand_id: string
  organization_id: string
  changed_by: string
  previous_status: DemandStatus
  new_status: DemandStatus
  notes?: string
  created_at?: string
  profiles?: Profile
}

export interface BriefingTemplate {
  id: string
  demand_type: string
  area_of_law: string
  name: string
  fields: BriefingField[]
  created_at?: string
}

export interface BriefingField {
  key: string
  label: string
  type: 'text' | 'textarea' | 'select' | 'checkbox' | 'date'
  required: boolean
  options?: string[]
  placeholder?: string
}

// Planos oficiais PennaJus v4 (subscriptions.plan_code). Sem plano free:
// o teste será trial do Pro via Stripe.
export type PlanCode = 'start' | 'pro' | 'premium'

export interface PlanInfo {
  code: PlanCode
  name: string
  priceCents: number      // mensalidade em centavos de BRL (bate com o Price no Stripe)
  demandsLimit: number    // demandas por mês
  hasOffice: boolean      // true = escritório com gestor (admin) e membros; false = advogado solo
  features: string[]      // só os recursos próprios; os do plano incluído vêm de `includes`
  includes?: PlanCode     // plano anterior cujos recursos este também tem ("Tudo do Start")
  trialDays?: number      // dias grátis na primeira assinatura (Checkout do Stripe); só o Pro tem
}

// Selo do trial exibido na home e no cadastro (null = plano sem trial)
export function planTrialLabel(code: PlanCode): string | null {
  const days = PLANS[code].trialDays
  return days ? `${days} dias grátis na primeira assinatura` : null
}

// Recurso de roadmap: termina com este sufixo e é exibido apagado, com relógio
export const ROADMAP_SUFFIX = '(em desenvolvimento)'

// Fonte única dos planos — todo lugar que precisa de nome, preço ou limite lê daqui.
export const PLANS: Record<PlanCode, PlanInfo> = {
  start: {
    code: 'start',
    name: 'Start',
    priceCents: 19700,
    demandsLimit: 15,
    hasOffice: false,
    features: [
      '15 demandas/mês incluídas',
      'Todos os tipos de documentos',
      'Dashboard do escritório',
      'Suporte por e-mail',
    ],
  },
  pro: {
    code: 'pro',
    name: 'Pro',
    priceCents: 49700,
    demandsLimit: 40,
    hasOffice: true,
    includes: 'start',
    trialDays: 14,
    features: [
      '40 demandas/mês incluídas',
      'Múltiplos usuários (membros do escritório)',
    ],
  },
  premium: {
    code: 'premium',
    name: 'Premium',
    priceCents: 99700,
    demandsLimit: 100,
    hasOffice: true,
    includes: 'pro',
    features: [
      '100 demandas/mês incluídas',
      `Suporte 24/7 ${ROADMAP_SUFFIX}`,
      `Relatórios avançados ${ROADMAP_SUFFIX}`,
    ],
  },
}

export interface PlanFeature {
  label: string
  roadmap: boolean        // true = ainda não disponível (exibir como promessa de roadmap)
}

// Lista exibida ao cliente: "Tudo do <plano incluído>" + recursos próprios
export function planFeatureList(code: PlanCode): PlanFeature[] {
  const { includes, features } = PLANS[code]
  const labels = includes ? [`Tudo do ${PLANS[includes].name}`, ...features] : features
  return labels.map((label) => ({ label, roadmap: label.endsWith(ROADMAP_SUFFIX) }))
}

export const PLAN_CODES = Object.keys(PLANS) as PlanCode[]

export function isPlanCode(value: unknown): value is PlanCode {
  return typeof value === 'string' && value in PLANS
}

// Ex.: 19700 -> "R$ 197,00"
export function formatPlanPrice(priceCents: number): string {
  return (priceCents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

// Status de subscriptions.status — mesmos nomes do Stripe, pro webhook gravar direto.
export type SubscriptionStatus =
  | 'active' | 'trialing' | 'past_due' | 'canceled'
  | 'unpaid' | 'incomplete' | 'incomplete_expired' | 'paused'

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  active: 'Ativa',
  trialing: 'Em teste',
  past_due: 'Inadimplente',
  canceled: 'Cancelada',
  unpaid: 'Não paga',
  incomplete: 'Incompleta',
  incomplete_expired: 'Expirada',
  paused: 'Pausada',
}

// Valores antigos em português (DATABASE.md v1) -> nome Stripe.
// Remover quando a migration de status normalizar o banco.
const LEGACY_SUBSCRIPTION_STATUS: Record<string, SubscriptionStatus> = {
  ativo: 'active',
  cancelado: 'canceled',
  inadimplente: 'past_due',
}

export function normalizeSubscriptionStatus(value: unknown): SubscriptionStatus | null {
  if (typeof value !== 'string') return null
  if (value in SUBSCRIPTION_STATUS_LABELS) return value as SubscriptionStatus
  return LEGACY_SUBSCRIPTION_STATUS[value] ?? null
}

export interface Subscription {
  id: string
  organization_id: string
  // string (e não PlanCode) até a migration converter linhas antigas como 'free'
  plan_code: string
  status: string
  // Contador cru: só vale se usage_period_start for o período atual. Para a tela use getDemandUsage (lib/quota).
  demands_used: number
  demands_limit: number
  usage_period_start?: string | null
  current_period_start?: string | null
  created_at?: string
}

export interface AuditLog {
  id: string
  organization_id: string
  user_id: string
  action: string
  entity: string
  entity_id: string
  previous_data?: Record<string, unknown>
  new_data?: Record<string, unknown>
  created_at?: string
}

// Labels em português para exibição
export const STATUS_LABELS: Record<DemandStatus, string> = {
  received: 'Recebido',
  in_triage: 'Em Triagem',
  awaiting_complement: 'Aguardando Complemento',
  in_production: 'Em Produção',
  in_internal_review: 'Em Revisão Interna',
  delivered: 'Em Revisão',
  revision_requested: 'Ajustes Solicitados',
  finalized: 'Finalizado',
  archived: 'Arquivado',
  deletion_requested: 'Exclusão Solicitada',
  in_ai_production: 'Em Produção IA',
  in_supervision: 'Em Supervisão',
  in_lawyer_review: 'Em Revisão do Advogado',
  adjustments_requested: 'Ajustes Solicitados',
  signature_checkpoint: 'Checkpoint de Assinatura',
}

export const URGENCY_LABELS: Record<DemandUrgency, string> = {
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
  urgent: 'Urgente',
}

// Valores em português para display, mas o banco usa inglês
export const DEMAND_TYPES = [
  'Contrato',
  'Petição',
  'Parecer Jurídico',
  'Notificação Extrajudicial',
  'Procuração',
  'Estatuto/Regimento',
  'Acordo',
  'Recurso',
  'Memorando',
  'Outro',
]

// Áreas de atuação — 22 slugs oficiais (enum legal_area no banco).
// O banco só aceita esses valores; qualquer coisa fora do enum é rejeitada.
// Expansão de 12 → 22 em 29/12/2026 (migration v2_9d).
export type LegalArea =
  | 'criminal'
  | 'empresarial'
  | 'civel_contencioso'
  | 'trabalhista'
  | 'tributario'
  | 'familia_sucessoes'
  | 'consumidor'
  | 'ambiental'
  | 'administrativo'
  | 'digital'
  | 'previdenciario'
  | 'imobiliario'
  | 'constitucional'
  | 'bancario_financeiro'
  | 'medico_saude'
  | 'propriedade_intelectual'
  | 'eleitoral'
  | 'agrario'
  | 'maritimo_portuario'
  | 'notarial_registral'
  | 'societario'
  | 'publico_regulatorio'

// Rótulo exibido -> slug enviado ao banco. Preserva ordem intencional.
export const LEGAL_AREAS: { slug: LegalArea; label: string }[] = [
  { slug: 'criminal',                label: 'Criminal' },
  { slug: 'empresarial',             label: 'Empresarial' },
  { slug: 'societario',              label: 'Societário' },
  { slug: 'civel_contencioso',       label: 'Contencioso Cível' },
  { slug: 'trabalhista',             label: 'Trabalhista' },
  { slug: 'tributario',              label: 'Tributário' },
  { slug: 'familia_sucessoes',       label: 'Família e Sucessões' },
  { slug: 'consumidor',              label: 'Consumidor' },
  { slug: 'ambiental',               label: 'Ambiental' },
  { slug: 'administrativo',          label: 'Administrativo' },
  { slug: 'publico_regulatorio',     label: 'Público Regulatório' },
  { slug: 'constitucional',          label: 'Constitucional' },
  { slug: 'digital',                 label: 'Digital (LGPD, internet)' },
  { slug: 'previdenciario',          label: 'Previdenciário' },
  { slug: 'imobiliario',             label: 'Imobiliário' },
  { slug: 'bancario_financeiro',     label: 'Bancário e Financeiro' },
  { slug: 'medico_saude',            label: 'Médico e da Saúde' },
  { slug: 'propriedade_intelectual', label: 'Propriedade Intelectual' },
  { slug: 'eleitoral',               label: 'Eleitoral' },
  { slug: 'agrario',                 label: 'Agrário' },
  { slug: 'maritimo_portuario',      label: 'Marítimo e Portuário' },
  { slug: 'notarial_registral',      label: 'Notarial e Registral' },
]

// Retro-compatibilidade temporária: alguns lugares ainda importam AREAS_OF_LAW.
// Aqui a lista vira a de RÓTULOS extraídos de LEGAL_AREAS.
export const AREAS_OF_LAW = LEGAL_AREAS.map(a => a.label)

// Mapa rótulo -> slug (usado ao gravar no banco)
export const AREA_LABEL_TO_SLUG: Record<string, LegalArea> =
  Object.fromEntries(LEGAL_AREAS.map(a => [a.label, a.slug])) as Record<string, LegalArea>

// Mapeamento de valores frontend (português) para backend (inglês)
export const DEMAND_TYPE_MAP: Record<string, string> = {
  'Contrato': 'contract',
  'Petição': 'petition',
  'Parecer Jurídico': 'legal_opinion',
  'Notificação Extrajudicial': 'extrajudicial_notification',
  'Procuração': 'power_of_attorney',
  'Estatuto/Regimento': 'statute',
  'Acordo': 'agreement',
  'Recurso': 'appeal',
  'Memorando': 'memorandum',
  'Outro': 'other',
}

// Inverso de DEMAND_TYPE_MAP: slug do banco (inglês) -> rótulo exibido (pt-BR).
export const DEMAND_TYPE_LABEL: Record<string, string> = Object.fromEntries(
  Object.entries(DEMAND_TYPE_MAP).map(([label, slug]) => [slug, label]),
)

// Rótulo de exibição de demand_type; cai no próprio valor quando o slug é desconhecido.
export function demandTypeLabel(slug: string | null | undefined): string {
  if (!slug) return ''
  return DEMAND_TYPE_LABEL[slug] ?? slug
}

export const URGENCY_MAP: Record<string, string> = {
  'low': 'low',
  'medium': 'medium',
  'high': 'high',
  'urgent': 'urgent',
}

// Reverso para display
export const URGENCY_REVERSE_MAP: Record<string, string> = {
  'low': 'low',
  'medium': 'medium',
  'high': 'high',
  'urgent': 'urgent',
}
// Canal de Lacunas (Fase 1-A)
export type GapReason = 'low_retrieval' | 'no_anchor' | 'high_uncertainty'
export type GapAdvogadoAction = 'pending' | 'adapted' | 'written_free' | 'ignored'

export interface TrainerGap {
  id: string
  demand_id: string
  organization_id: string
  trecho_recusado: string
  reason: GapReason
  retrieval_scores: Record<string, number>
  advogado_action: GapAdvogadoAction
  gap_contribution_id: string | null
  status: string
  created_at: string
  trainer_response: string | null
  trainer_response_at: string | null
  resolved_at: string | null
}

export interface GapResolveInput {
  action: 'adapted' | 'written_free' | 'ignored'
  input?: string
  legal_area?: string
  artigo_lei?: string
}
