// SEED DE DESENVOLVIMENTO — cria assistente@pro.test (role 'assistant') na organização do pro@pennajus.com.
// Espelha o caminho de app/api/escritorio/membros/criar (auth.admin.createUser -> profiles.upsert -> organization_members -> audit_logs).
// NÃO RODAR com --apply sem a autorização digitada pelo Franco:
//   "autorizo criar user assistente@pro.test em produção, organização do pro@pennajus.com, role assistant, senha Teste@Pennajus2026!"
// Uso:  node --env-file=.env.local scripts/seed-assistente.mjs           (SIMULAÇÃO: só lê; imprime cada operação com os valores)
//       node --env-file=.env.local scripts/seed-assistente.mjs --apply   (executa)
import { createClient } from '@supabase/supabase-js'

const APPLY = process.argv.includes('--apply')
const EMAIL = 'assistente@pro.test'
const PASSWORD = 'Teste@Pennajus2026!'
const FULL_NAME = 'Assistente Pro (teste)'
const OWNER_EMAIL = 'pro@pennajus.com'

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const show = (o) => JSON.stringify(o, null, 2)

// ---- leituras (nunca gravam) ----
const { data: owner } = await db.from('profiles').select('id, role').eq('email', OWNER_EMAIL).maybeSingle()
if (!owner) throw new Error(`${OWNER_EMAIL} não encontrado`)
const { data: om } = await db.from('organization_members').select('organization_id').eq('user_id', owner.id).eq('role', 'admin').eq('status', 'active').maybeSingle()
if (!om) throw new Error(`${OWNER_EMAIL} não é admin ativo de uma organização`)
const { data: org } = await db.from('organizations').select('id, name').eq('id', om.organization_id).single()
const { data: sub } = await db.from('subscriptions').select('plan_code, status').eq('organization_id', org.id).maybeSingle()
const { data: existing } = await db.from('profiles').select('id').eq('email', EMAIL).maybeSingle()

console.log(`\nOrganização alvo: ${org.name} (${org.id}) | plano ${sub?.plan_code} ${sub?.status}`)
if (existing) { console.log(`\nABORTA: ${EMAIL} já existe (profile ${existing.id}). Nada a fazer.`); process.exit(existing ? 1 : 0) }

const profileRow = { id: '<id gerado pelo Auth>', full_name: FULL_NAME, email: EMAIL, role: 'assistente', cpf: null, oab_number: null, oab_uf: null }
const memberRow = { organization_id: org.id, user_id: '<id gerado pelo Auth>', role: 'assistant', status: 'active', is_reviewer: false }
const auditRow = { organization_id: org.id, user_id: null, action: 'seed_member_created', entity: 'organization_members', entity_id: '<id gerado pelo Auth>',
  new_data: { email: EMAIL, org_role: 'assistant', profile_role: 'assistente', created: true, invited: false, seed: true } }

console.log('\nOPERAÇÕES (nesta ordem):')
console.log(`\n1) auth.users  — supabase.auth.admin.createUser:\n${show({ email: EMAIL, password: PASSWORD, email_confirm: true, user_metadata: { full_name: FULL_NAME, email: EMAIL } })}`)
console.log('   (o trigger on_auth_user_created insere sozinho em public.profiles: id, full_name, email; role vem do default \'advogado\')')
console.log(`\n2) public.profiles — upsert (mesmo comando da rota de membros; só corrige role para 'assistente'):\n${show(profileRow)}`)
console.log(`\n3) public.organization_members — insert:\n${show(memberRow)}`)
console.log(`\n4) public.audit_logs — insert:\n${show(auditRow)}`)
console.log('\nNÃO toca em: subscriptions, demands, deliveries, organizations, nenhum outro usuário.')

if (!APPLY) { console.log('\nSIMULAÇÃO: nada foi gravado. Rode com --apply somente após a autorização digitada.'); process.exit(0) }

// ---- execução ----
const { data: created, error } = await db.auth.admin.createUser({
  email: EMAIL, password: PASSWORD, email_confirm: true, user_metadata: { full_name: FULL_NAME, email: EMAIL },
})
if (error) throw error
const userId = created.user.id

const { error: pErr } = await db.from('profiles').upsert({ ...profileRow, id: userId })
if (pErr) throw pErr
const { data: prof } = await db.from('profiles').select('role').eq('id', userId).single()
if (prof.role === 'admin' || prof.role === 'operador') throw new Error('profile ficou como equipe PennaJus — abortado para revisão manual')

const { error: mErr } = await db.from('organization_members').insert({ ...memberRow, user_id: userId })
if (mErr) throw mErr
await db.from('audit_logs').insert({ ...auditRow, entity_id: userId })
console.log(`\nOK: ${EMAIL} criado (id ${userId}) como assistant em ${org.name}.`)
