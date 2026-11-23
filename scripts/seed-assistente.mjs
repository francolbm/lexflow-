// SEED DE DESENVOLVIMENTO — cria assistente@pro.test (role 'assistant') na organização do pro@pennajus.com.
// NÃO RODAR sem a autorização digitada pelo Franco:
//   "autorizo criar user assistente@pro.test em produção, organização do pro@pennajus.com, role assistant, senha Teste@Pennajus2026!"
// Uso:  node --env-file=.env.local scripts/seed-assistente.mjs           (simulação: só mostra o que faria)
//       node --env-file=.env.local scripts/seed-assistente.mjs --apply   (executa)
import { createClient } from '@supabase/supabase-js'

const APPLY = process.argv.includes('--apply')
const EMAIL = 'assistente@pro.test'
const PASSWORD = 'Teste@Pennajus2026!'
const OWNER_EMAIL = 'pro@pennajus.com'

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })

const { data: owner } = await db.from('profiles').select('id').eq('email', OWNER_EMAIL).maybeSingle()
if (!owner) throw new Error(`${OWNER_EMAIL} não encontrado`)
const { data: om } = await db.from('organization_members').select('organization_id').eq('user_id', owner.id).eq('role', 'admin').eq('status', 'active').maybeSingle()
if (!om) throw new Error(`${OWNER_EMAIL} não é admin ativo de uma organização`)

console.log(`Organização de ${OWNER_EMAIL}: ${om.organization_id}`)
console.log(`Vai criar ${EMAIL} (role assistant, is_reviewer=false).`)
if (!APPLY) { console.log('SIMULAÇÃO: nada foi gravado. Rode com --apply após a autorização digitada.'); process.exit(0) }

const { data: created, error } = await db.auth.admin.createUser({
  email: EMAIL, password: PASSWORD, email_confirm: true, user_metadata: { full_name: 'Assistente Pro (teste)' },
})
if (error) throw error
const userId = created.user.id

// o trigger de signup cria o profile; garante que NÃO é equipe PennaJus
const { data: prof } = await db.from('profiles').select('role').eq('id', userId).maybeSingle()
if (!prof) await db.from('profiles').insert({ id: userId, email: EMAIL, full_name: 'Assistente Pro (teste)', role: 'assistente' })
else if (prof.role === 'admin' || prof.role === 'operador') throw new Error('profile criado como equipe PennaJus — abortando para revisão manual')

const { error: mErr } = await db.from('organization_members').insert({
  organization_id: om.organization_id, user_id: userId, role: 'assistant', status: 'active', is_reviewer: false,
})
if (mErr) throw mErr
console.log(`OK: ${EMAIL} criado (id ${userId}) como assistant em ${om.organization_id}.`)
