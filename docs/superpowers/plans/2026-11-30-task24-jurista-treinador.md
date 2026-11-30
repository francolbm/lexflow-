# Task #24 — Jurista Treinador (Dr. Gabriel) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Criar conta `gabriel@pennajus.com` com role `jurista_treinador` (staff PennaJus, global) + infra pra Gabriel (i) deixar feedback estruturado em versões de peça e (ii) subir modelos autorais, reusando o painel `/admin` existente.

**Architecture:** Role novo em `profiles.role` ('jurista_treinador') = staff PennaJus com visão global e permissões restritas (lê demandas/deliveries, escreve só em `training_feedback` e `training_models`). Duas tabelas novas + um bucket privado `training-models` + duas rotas POST + bloco de feedback na página de demanda admin + rota nova `/admin/modelos`. Gate de acesso ampliado em `(admin)/*` pra incluir `jurista_treinador`.

**Tech Stack:** Next.js 14 (App Router), Supabase (Postgres + Storage + Auth), TypeScript, Vitest. Estilo: aspas simples, sem ponto e vírgula.

**Spec:** `06_Operacional/Prompts_Code/task-24-conta-gabriel-legal-trainer-30nov.md` + confirmações da conversa de 30/11/2026 (5 pontos de VERIFICAR PRIMEIRO).

## Global Constraints

- **Banco é produção único** — toda mudança de schema vai como arquivo em `db/migrations/` e só aplica após autorização digitada pelo Franco.
- **Sem push na `main` até Franco testar em localhost** os 3 cenários (login Gabriel → feedback → upload).
- **Estilo:** aspas simples, sem ponto e vírgula; não reformatar arquivos em massa.
- **Idioma:** pt-BR em mensagens de UI, erros e nomes de domínio.
- **Enum `legal_area`** (12 slugs oficiais em `lib/types.ts`): `civil`, `trabalhista`, `tributario`, `empresarial`, `consumidor`, `familia`, `sucessoes`, `imobiliario`, `previdenciario`, `administrativo`, `penal`, `ambiental`. Qualquer área em `training_models.area_of_law` usa `LegalArea`.
- **`npx tsc --noEmit` e `npx vitest run` limpos** antes de entregar.
- **Audit log:** toda ação de treinamento grava em `audit_logs` com actions `training_feedback_created` e `training_model_uploaded`.
- **Role name:** `'jurista_treinador'` em `profiles.role` (pt-BR, segue padrão `advogado`/`operador`).

## Review Focus

Inputs/modos de falha que o spec implica mas nenhum teste de tarefa obviamente exercita (pinned ao teste da task que detém o código):

1. **Usuário não autenticado chamando `/api/trainer/feedback` ou `/api/trainer/upload-model`** → 401, nunca 500. (Task 4 e Task 5.)
2. **Staff PennaJus comum (`operador`/`admin`) chamando endpoints `/api/trainer/*`** → 403, só `jurista_treinador` escreve. (Task 4 e Task 5.)
3. **Upload de arquivo não-PDF/DOCX** (ex: `.exe`, `.jpg`, texto puro) via magic bytes, não só mime declarado → 415. (Task 5.)
4. **`delivery_id` inexistente ou de demanda inexistente** em `training_feedback` → 404, não 500 nem FK leak. (Task 4.)
5. **Gabriel tentando atualizar/deletar feedback já salvo** (via SELECT+UPDATE pelo client) → RLS bloqueia UPDATE/DELETE; feedback é append-only. (Task 3.)

---

## File Structure

**Backend (SQL):**
- Create: `db/migrations/v2_1a_jurista_treinador.sql` — role, tabelas, bucket, RLS.
- Create: `db/migrations/v2_1a_rollback.sql` — reverse.

**Backend (TS):**
- Create: `app/api/trainer/feedback/route.ts` — POST cria `training_feedback`.
- Create: `app/api/trainer/upload-model/route.ts` — POST recebe arquivo + metadata.
- Create: `lib/trainer-access.ts` — `requireTrainer()` helper (espelha `requireOffice`).
- Create: `lib/trainer.ts` — constantes (`TRAINING_MODELS_BUCKET`, `trainingModelPath()`, tipos `TrainingVerdict`).
- Modify: `app/(admin)/admin/page.tsx` — gate aceita `jurista_treinador`.
- Modify: `app/(admin)/admin/demandas/[id]/page.tsx` — gate + render do `<TrainerFeedbackPanel>`.
- Create: `components/trainer/TrainerFeedbackPanel.tsx` — client component: textarea + 3 radios + salvar.
- Create: `app/(admin)/admin/modelos/page.tsx` — server page lista modelos + form upload.
- Create: `components/trainer/TrainerUploadForm.tsx` — client component: drag/drop + área do direito.

**Scripts:**
- Create: `scripts/seed-trainer.mjs` — espelha `seed-assistente.mjs`, cria `gabriel@pennajus.com`.

**Tests:**
- Create: `app/api/trainer/feedback/route.test.ts`
- Create: `app/api/trainer/upload-model/route.test.ts`
- Create: `lib/trainer-access.test.ts`
- Create: `components/trainer/TrainerFeedbackPanel.test.tsx`

---

### Task 1: Migração SQL — role, tabelas, bucket, RLS

**Files:**
- Create: `db/migrations/v2_1a_jurista_treinador.sql`
- Create: `db/migrations/v2_1a_rollback.sql`

**Interfaces:**
- Produces:
  - Função SQL `public.is_legal_trainer() RETURNS boolean` (lê `profiles.role = 'jurista_treinador'` pra `auth.uid()`).
  - Tabela `public.training_feedback(id uuid pk, demand_id uuid not null → demands, delivery_id uuid not null → deliveries, trainer_id uuid not null → auth.users, verdict text check in ('approved','rejected','needs_adjustment'), feedback_text text not null, created_at timestamptz default now())`.
  - Tabela `public.training_models(id uuid pk, uploaded_by uuid not null → auth.users, area_of_law legal_area not null, storage_path text not null unique, original_filename text not null, file_size int not null, mime_type text not null check in ('application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document'), authorship_confirmed boolean not null default true, notes text, created_at timestamptz default now())`.
  - Bucket `training-models` privado (sem policies de leitura pública).

- [ ] **Step 1: Escrever o SQL da migration**

Arquivo `db/migrations/v2_1a_jurista_treinador.sql`:

- Adiciona CHECK em `public.profiles.role IN ('advogado','assistente','operador','admin','jurista_treinador')` (se já houver CHECK, DROPa e recria).
- Cria `public.is_legal_trainer()` análoga a `is_platform_staff()`.
- Cria `public.training_feedback` com FKs e CHECK no verdict.
- Cria `public.training_models` com FK em `auth.users`, `area_of_law legal_area` (enum já existe), CHECK em mime_type.
- `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` nas duas.
- Policies:
  - `training_feedback`: SELECT pra staff PennaJus (`is_platform_staff() OR is_legal_trainer()`); INSERT só pra `is_legal_trainer()` e com `trainer_id = auth.uid()`; sem UPDATE/DELETE.
  - `training_models`: SELECT pra `is_platform_staff() OR is_legal_trainer()`; INSERT só pra `is_legal_trainer()` com `uploaded_by = auth.uid()`; sem UPDATE/DELETE.
- `INSERT INTO storage.buckets (id, name, public) VALUES ('training-models','training-models', false) ON CONFLICT DO NOTHING`.
- Policy storage: SELECT/INSERT em `storage.objects WHERE bucket_id = 'training-models'` só pra `is_legal_trainer()` (upload) e `is_platform_staff() OR is_legal_trainer()` (leitura via service client).

Rollback: DROP POLICY, DROP TABLE, DROP FUNCTION, DELETE FROM storage.buckets.

- [ ] **Step 2: Mostrar o SQL completo pro Franco e aguardar autorização digitada**

Imprimir o conteúdo dos dois arquivos e esperar a frase: `"autorizo aplicar v2_1a_jurista_treinador em produção"`.

- [ ] **Step 3: Aplicar via Supabase MCP (`apply_migration`)**

Só depois da autorização.

- [ ] **Step 4: Verificar no banco**

```sql
SELECT 1 FROM pg_proc WHERE proname = 'is_legal_trainer';
SELECT 1 FROM information_schema.tables WHERE table_name IN ('training_feedback','training_models');
SELECT 1 FROM storage.buckets WHERE id = 'training-models';
```
Esperado: 3 linhas retornadas.

- [ ] **Step 5: Commit**

```bash
git add db/migrations/v2_1a_jurista_treinador.sql db/migrations/v2_1a_rollback.sql
git commit -m "feat(db): v2_1a role jurista_treinador + training_feedback/training_models + bucket"
```

---

### Task 2: Criação da conta `gabriel@pennajus.com`

**Files:**
- Create: `scripts/seed-trainer.mjs`

**Interfaces:**
- Consumes: migration da Task 1 aplicada (precisa do role aceito pelo CHECK).
- Produces: usuário em `auth.users` + linha em `profiles` com `role='jurista_treinador'` + linha em `audit_logs` (`action='seed_trainer_created'`). Não insere em `organization_members` (Gabriel é global, sem escritório).

- [ ] **Step 1: Escrever `scripts/seed-trainer.mjs` espelhando `seed-assistente.mjs`**

Constantes:
```js
const EMAIL = 'gabriel@pennajus.com'
const PASSWORD = '<gerada no momento, 12 chars>' // usar função análoga à gerarSenhaTemporaria
const FULL_NAME = 'Dr. Gabriel Camata'
```

Operações em simulação (sem `--apply`): imprime o plano. Com `--apply`:
1. `auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name, email } })`
2. `profiles.upsert({ id, full_name, email, role: 'jurista_treinador', cpf: null, oab_number, oab_uf })` — Gabriel tem OAB, mas Franco pode passar via env ou prompt.
3. `audit_logs.insert({ organization_id: null, user_id: null, action: 'seed_trainer_created', entity: 'profiles', entity_id: userId, new_data: { email, role: 'jurista_treinador', seed: true } })`
4. Imprime a senha temporária pro Franco repassar.

Não toca em `organization_members`.

- [ ] **Step 2: Rodar em simulação**

```bash
node --env-file=.env.local scripts/seed-trainer.mjs
```
Esperado: output listando as 3 operações com `<id gerado>` como placeholder, mensagem `SIMULAÇÃO: nada foi gravado`.

- [ ] **Step 3: Aguardar autorização digitada do Franco e rodar com `--apply`**

Frase: `"autorizo criar gabriel@pennajus.com em produção, role jurista_treinador"`.

```bash
node --env-file=.env.local scripts/seed-trainer.mjs --apply
```
Esperado: `OK: gabriel@pennajus.com criado (id ...) como jurista_treinador.` + senha impressa.

- [ ] **Step 4: Verificar no banco**

```sql
SELECT role FROM profiles WHERE email = 'gabriel@pennajus.com';
```
Esperado: `jurista_treinador`.

- [ ] **Step 5: Commit**

```bash
git add scripts/seed-trainer.mjs
git commit -m "feat(trainer): seed-trainer.mjs cria gabriel@pennajus.com"
```

---

### Task 3: Helper `requireTrainer` + testes RLS

**Files:**
- Create: `lib/trainer-access.ts`
- Create: `lib/trainer-access.test.ts`
- Create: `lib/trainer.ts`

**Interfaces:**
- Produces:
  - `export async function requireTrainer(): Promise<{ userId: string } | NextResponse>` em `lib/trainer-access.ts` — autentica, lê `profiles.role`, retorna `NextResponse.json({error}, {status})` com 401 (sem user) ou 403 (role != 'jurista_treinador'), senão `{ userId }`.
  - `export const TRAINING_MODELS_BUCKET = 'training-models'` em `lib/trainer.ts`.
  - `export function trainingModelPath(modelId: string, ext: 'pdf'|'docx'): string` → `${modelId}.${ext}`.
  - `export type TrainingVerdict = 'approved' | 'rejected' | 'needs_adjustment'`.

- [ ] **Step 1: Escrever o teste falhando**

`lib/trainer-access.test.ts`:
```ts
test('requireTrainer sem user devolve 401', async () => { ... })
test('requireTrainer com profile.role != jurista_treinador devolve 403', async () => { ... })
test('requireTrainer com role jurista_treinador devolve { userId }', async () => { ... })
```
Usar `fake-supabase.ts` existente como base.

- [ ] **Step 2: Rodar `npx vitest run lib/trainer-access.test.ts`**

Esperado: FAIL — módulo não existe.

- [ ] **Step 3: Implementar `requireTrainer` em `lib/trainer-access.ts`**

Assinatura acima; usar `createClient()` do server pra `auth.getUser()`, service client pra ler `profiles.role`.

- [ ] **Step 4: Rodar vitest**

Esperado: PASS nos 3 testes.

- [ ] **Step 5: Teste integração RLS (manual via SQL)**

Com Gabriel logado (jwt via supabase SQL):
```sql
-- deve falhar: UPDATE em training_feedback
UPDATE training_feedback SET feedback_text = 'x' WHERE id = ...;
-- deve falhar: INSERT em demands
INSERT INTO demands (...) VALUES (...);
-- deve passar: INSERT em training_feedback com trainer_id = auth.uid()
```
Documentar em `docs/superpowers/plans/task24-rls-manual-checks.md` ou rodar durante o teste em localhost (Task 7).

- [ ] **Step 6: Commit**

```bash
git add lib/trainer-access.ts lib/trainer.ts lib/trainer-access.test.ts
git commit -m "feat(trainer): requireTrainer + constantes training-models"
```

---

### Task 4: `POST /api/trainer/feedback`

**Files:**
- Create: `app/api/trainer/feedback/route.ts`
- Create: `app/api/trainer/feedback/route.test.ts`

**Interfaces:**
- Consumes: `requireTrainer` (Task 3), `TrainingVerdict` (Task 3), `training_feedback` (Task 1).
- Produces:
  - `POST /api/trainer/feedback`: body `{ demand_id: string, delivery_id: string, verdict: TrainingVerdict, feedback_text: string }` → 201 `{ id }` | 400 (payload inválido/texto vazio) | 401 | 403 | 404 (delivery não encontrada) | 500.
  - Após insert, grava `audit_logs` com `action='training_feedback_created'`, `entity='training_feedback'`, `entity_id`, `new_data` com payload.

- [ ] **Step 1: Escrever os testes falhando**

`app/api/trainer/feedback/route.test.ts`:
```ts
test('POST sem user → 401', async () => {...})
test('POST com role operador → 403', async () => {...})
test('POST com delivery_id inexistente → 404', async () => {...})
test('POST com feedback_text vazio → 400', async () => {...})
test('POST com verdict inválido → 400', async () => {...})
test('POST válido → 201 + registro + audit_log', async () => {...})
```

- [ ] **Step 2: Rodar `npx vitest run app/api/trainer/feedback`**

Esperado: FAIL (módulo não existe).

- [ ] **Step 3: Implementar `app/api/trainer/feedback/route.ts`**

Fluxo: `requireTrainer` → valida payload → `service.from('deliveries').select('demand_id').eq('id', delivery_id).single()` (404 se não existir ou se demand_id mismatch) → `service.from('training_feedback').insert(...)` → `audit_logs.insert(...)` → 201.

- [ ] **Step 4: Rodar vitest**

Esperado: PASS em todos os 6 testes.

- [ ] **Step 5: Commit**

```bash
git add app/api/trainer/feedback/
git commit -m "feat(trainer): POST /api/trainer/feedback"
```

---

### Task 5: `POST /api/trainer/upload-model`

**Files:**
- Create: `app/api/trainer/upload-model/route.ts`
- Create: `app/api/trainer/upload-model/route.test.ts`

**Interfaces:**
- Consumes: `requireTrainer`, `TRAINING_MODELS_BUCKET`, `trainingModelPath`, `LEGAL_AREAS` (`lib/types.ts`).
- Produces:
  - `POST /api/trainer/upload-model` multipart: `file` (File), `area_of_law` (LegalArea slug), `notes` (opcional) → 201 `{ id, storage_path }` | 400 (payload) | 401 | 403 | 413 (>10MB) | 415 (mime ou magic bytes inválidos).
  - Audit log `training_model_uploaded`.

- [ ] **Step 1: Escrever testes falhando**

```ts
test('upload sem user → 401')
test('upload como operador → 403')
test('upload com area_of_law fora dos 12 slugs → 400')
test('upload com arquivo > 10MB → 413')
test('upload de .jpg (mime declarado pdf, magic bytes jpg) → 415')
test('upload PDF válido → 201, registro + arquivo no bucket + audit_log')
```

Constante `TRAINING_MODEL_MAX_BYTES = 10 * 1024 * 1024`.

- [ ] **Step 2: Rodar vitest**

Esperado: FAIL.

- [ ] **Step 3: Implementar a rota**

Fluxo:
- `requireTrainer` → extrai multipart → valida `area_of_law in LEGAL_AREAS.map(a=>a.slug)` → valida tamanho → valida magic bytes (PDF `%PDF-`, DOCX é zip com `[Content_Types].xml` — basta checar 4 bytes `PK\x03\x04` + extensão) → gera `modelId = crypto.randomUUID()` → `storage.from('training-models').upload(path, bytes, { contentType })` → `training_models.insert(...)` → se insert falhar, `storage.remove([path])` → `audit_logs.insert(...)` → 201.

- [ ] **Step 4: Rodar vitest**

Esperado: PASS nos 6 testes.

- [ ] **Step 5: Commit**

```bash
git add app/api/trainer/upload-model/
git commit -m "feat(trainer): POST /api/trainer/upload-model"
```

---

### Task 6: UI — gate ampliado + painel de feedback + página de modelos

**Files:**
- Modify: `app/(admin)/admin/page.tsx` (linha 26) + `app/(admin)/admin/demandas/[id]/page.tsx` (linha 27) + demais `(admin)/*` que fazem o mesmo gate.
- Create: `components/trainer/TrainerFeedbackPanel.tsx`
- Create: `components/trainer/TrainerFeedbackPanel.test.tsx`
- Create: `app/(admin)/admin/modelos/page.tsx`
- Create: `components/trainer/TrainerUploadForm.tsx`

**Interfaces:**
- Consumes: `POST /api/trainer/feedback` e `POST /api/trainer/upload-model`.
- Produces:
  - Server page `app/(admin)/admin/modelos/page.tsx` lista `training_models` ordenados por `created_at desc`, agrupados por `area_of_law`, com nome e data.
  - `<TrainerFeedbackPanel demandId delivery={{id, version_no}} />` — textarea + 3 radios + submit; só renderiza se `profile.role === 'jurista_treinador'`.

- [ ] **Step 1: Ampliar gate em `/admin`**

Procurar todos `profile.role !== 'operador' && profile.role !== 'admin'` em `app/(admin)/**/page.tsx` com grep. Para cada arquivo, mudar pra `!['operador','admin','jurista_treinador'].includes(profile.role)`. Em `/admin/modelos` **somente**, o gate deve aceitar os 3 roles também (Gabriel sobe, Franco/staff vê a lista).

- [ ] **Step 2: Escrever teste do `TrainerFeedbackPanel`**

```tsx
test('mostra 3 radios + textarea + botão desabilitado se texto vazio')
test('ao submeter válido, chama fetch POST /api/trainer/feedback com body correto')
test('ao receber 201, limpa form e mostra "Feedback registrado"')
```

- [ ] **Step 3: Rodar vitest do component**

Esperado: FAIL.

- [ ] **Step 4: Implementar `TrainerFeedbackPanel`**

Client component (`'use client'`), state: `verdict`, `text`, `submitting`, `saved`. Submit via `fetch('/api/trainer/feedback', { method: 'POST', body: JSON.stringify(...) })`. Estilo: botão `Card` padrão do shadcn, radios `<RadioGroup>` do `components/ui`.

- [ ] **Step 5: Rodar vitest**

Esperado: PASS.

- [ ] **Step 6: Adicionar `<TrainerFeedbackPanel>` ao `app/(admin)/admin/demandas/[id]/page.tsx`**

Após o bloco de deliveries, renderizar o painel pra última delivery (`deliveries?.[0]`). Condicional: só se `profile.role === 'jurista_treinador'`. Ordenação já é `created_at desc` (linha 54).

- [ ] **Step 7: Implementar `app/(admin)/admin/modelos/page.tsx` + `TrainerUploadForm`**

Page lista `training_models` do service client, mostra tabela (área, nome original, data, quem enviou). Se `profile.role === 'jurista_treinador'`, renderiza `<TrainerUploadForm>` no topo: `<select>` com `LEGAL_AREAS`, `<input type="file" accept=".pdf,.docx">`, textarea opcional, botão submit — multipart POST pra `/api/trainer/upload-model`.

- [ ] **Step 8: Link de navegação**

Em algum lugar do nav `(admin)` (procurar `admin/layout.tsx` ou header), adicionar item "Modelos" apontando pra `/admin/modelos`. Visível só pra staff + trainer.

- [ ] **Step 9: Rodar `npx tsc --noEmit`**

Esperado: 0 erros.

- [ ] **Step 10: Commit**

```bash
git add app/(admin)/admin/page.tsx app/(admin)/admin/demandas/[id]/page.tsx app/(admin)/admin/modelos components/trainer
git commit -m "feat(trainer): gate ampliado + TrainerFeedbackPanel + /admin/modelos"
```

---

### Task 7: Verificação em localhost (3 cenários) + push

**Files:** nenhum modificado — este é um portão humano.

- [ ] **Step 1: Rodar `npx tsc --noEmit` e `npx vitest run` limpos**

Expected: 0 erros TS, todos os testes PASS.

- [ ] **Step 2: Rodar `npm run dev` em localhost:3123 e pedir Franco testar**

Cenário 1 (login): Franco loga como `gabriel@pennajus.com` com a senha temporária → Gabriel chega em `/admin` (ou é redirecionado pra login/perfil pra trocar senha, aí volta pra `/admin`).

Cenário 2 (feedback): Gabriel abre uma demanda em `/admin/demandas/[id]`, vê bloco "Feedback do Jurista Treinador", escreve, escolhe "Precisa Ajuste", salva. Franco confirma via SQL:
```sql
SELECT * FROM training_feedback ORDER BY created_at DESC LIMIT 1;
SELECT * FROM audit_logs WHERE action = 'training_feedback_created' ORDER BY created_at DESC LIMIT 1;
```

Cenário 3 (upload): Gabriel em `/admin/modelos` sobe um PDF de teste (área `civil`). Franco confirma:
```sql
SELECT * FROM training_models ORDER BY created_at DESC LIMIT 1;
SELECT * FROM storage.objects WHERE bucket_id = 'training-models' ORDER BY created_at DESC LIMIT 1;
SELECT * FROM audit_logs WHERE action = 'training_model_uploaded' ORDER BY created_at DESC LIMIT 1;
```

- [ ] **Step 3: Franco autoriza push**

Frase: `"autorizo push main task #24"`.

- [ ] **Step 4: Push**

```bash
git push origin main
```

---

## Self-Review

**1. Spec coverage:**
- ✅ Role `jurista_treinador` → Task 1
- ✅ Conta `gabriel@pennajus.com` → Task 2
- ✅ RLS específica → Task 1 + Task 3 (check manual)
- ✅ POST `/api/trainer/feedback` → Task 4
- ✅ POST `/api/trainer/upload-model` → Task 5
- ✅ Audit log por ação → Task 4 e Task 5
- ✅ Interface mínima + rota `/admin/modelos` → Task 6
- ✅ 3 cenários localhost → Task 7

**2. Step scan:** Cada step tem ação única verificável (escrever teste, rodar comando, implementar assinatura X, commit). Assinaturas de função estão explicitadas nas Interfaces.

**3. Type consistency:** `TrainingVerdict`, `TRAINING_MODELS_BUCKET`, `requireTrainer` aparecem com o mesmo nome em todas as tasks que consomem. `jurista_treinador` grafado igual em schema, seed, gate e teste.

**4. Review Focus:** 5 inputs/falhas listadas, cada um ancorado a uma task que tem teste correspondente. Caso "staff comum tentando endpoint" cobre operador e admin (Task 4/5 teste "POST com role operador → 403").

**5. Proportion:** Plano é 2-3× o spec, dentro do razoável pra um spec de ~130 linhas com 7 tasks concretas. Sem transcrição de código: bodies estão descritos como fluxo, não copiados.
