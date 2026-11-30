// SEED DE DESENVOLVIMENTO — cria gabriel@pennajus.com (role 'jurista_treinador') como STAFF PennaJus global.
// Não vincula a nenhuma organização. Permissões via RLS: lê demandas, escreve só em training_feedback e training_models.
// NÃO RODAR com --apply sem a autorização digitada pelo Franco:
//   "autorizo criar gabriel@pennajus.com em produção, role jurista_treinador"
// Uso:  node --env-file=.env.local scripts/seed-trainer.mjs           (SIMULAÇÃO: só lê; imprime cada operação com os valores)
//       node --env-file=.env.local scripts/seed-trainer.mjs --apply   (executa)
import { createClient } from '@supabase/supabase-js'
import { randomBytes } from 'crypto'

const APPLY = process.argv.includes('--apply')
const EMAIL = 'gabriel@pennajus.com'
const FULL_NAME = 'Dr. Gabriel Camata'
const OAB_NUMBER = process.env.GABRIEL_OAB_NUMBER || null
const OAB_UF = process.env.GABRIEL_OAB_UF || null

function gerarSenhaTemporaria() {
  // 12 caracteres, base64 url-safe, sem ambiguidade de padding. Espelha gerarSenhaTemporaria da rota /membros/criar.
  return randomBytes(9).toString('base64').replace(/[+/=]/g, '').slice(0, 12) + 'A9'
}

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const show = (o) => JSON.stringify(o, null, 2)

// ---- leituras (nunca gravam) ----
const { data: existing } = await db.from('profiles').select('id, role').eq('email', EMAIL).maybeSingle()

if (existing) {
  console.log(`\nABORTA: ${EMAIL} já existe (profile ${existing.id}, role=${existing.role}). Nada a fazer.`)
  process.exit(1)
}

const PASSWORD = gerarSenhaTemporaria()

const profileRow = { id: '<id gerado pelo Auth>', full_name: FULL_NAME, email: EMAIL, role: 'jurista_treinador', cpf: null, oab_number: OAB_NUMBER, oab_uf: OAB_UF }
const auditRow = {
  organization_id: null,
  user_id: null,
  action: 'seed_trainer_created',
  entity: 'profiles',
  entity_id: '<id gerado pelo Auth>',
  new_data: { email: EMAIL, role: 'jurista_treinador', seed: true },
}

console.log('\nOPERAÇÕES (nesta ordem):')
console.log(`\n1) auth.users  — supabase.auth.admin.createUser:\n${show({ email: EMAIL, password: PASSWORD, email_confirm: true, user_metadata: { full_name: FULL_NAME, email: EMAIL } })}`)
console.log('   (o trigger on_auth_user_created insere sozinho em public.profiles: id, full_name, email; role vem do default \'advogado\')')
console.log(`\n2) public.profiles — upsert (corrige role para 'jurista_treinador'):\n${show(profileRow)}`)
console.log(`\n3) public.audit_logs — insert:\n${show(auditRow)}`)
console.log('\nNÃO vincula a organization_members: Gabriel é staff PennaJus global, não membro de escritório.')
console.log('NÃO toca em: organizations, subscriptions, demands, deliveries, nenhum outro usuário.')

if (!APPLY) {
  console.log('\nSIMULAÇÃO: nada foi gravado. Rode com --apply somente após a autorização digitada.')
  console.log(`(Senha que seria gerada neste apply: ${PASSWORD} — será regerada ao rodar com --apply)`)
  process.exit(0)
}

// ---- execução ----
const { data: created, error } = await db.auth.admin.createUser({
  email: EMAIL,
  password: PASSWORD,
  email_confirm: true,
  user_metadata: { full_name: FULL_NAME, email: EMAIL },
})
if (error) throw error
const userId = created.user.id

const { error: pErr } = await db.from('profiles').upsert({ ...profileRow, id: userId })
if (pErr) throw pErr

const { data: prof } = await db.from('profiles').select('role').eq('id', userId).single()
if (prof.role !== 'jurista_treinador') {
  throw new Error(`profile ficou com role=${prof.role}, esperado jurista_treinador — abortado para revisão manual`)
}

await db.from('audit_logs').insert({ ...auditRow, entity_id: userId })

console.log(`\nOK: ${EMAIL} criado (id ${userId}) como jurista_treinador.`)
console.log(`\nSENHA TEMPORÁRIA: ${PASSWORD}`)
console.log('Repasse com segurança ao Dr. Gabriel. Ele troca a senha em /alterar-senha no primeiro login.')
