# Task #25 — Painel de Consumo (Passo 2) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 2 painéis híbridos de consumo de IA — staff PennaJus vê R$/tokens/breakdown técnico em `/admin/consumo`; admin do escritório vê plano/créditos/advogados em `/consumo`. Dados vêm do `audit_logs.new_data.usage` que o Passo 1 (commit `efcf054`) começou a persistir hoje.

**Architecture:** Agregações em runtime diretamente em `audit_logs` (sem MV/job — volume baixo esperado). Funções puras isoladas em `lib/consumo/` facilitam TDD e separam cálculo de renderização. Painéis são Server Components; gráficos usam SVG+CSS puro, sem dependência nova.

**Tech Stack:** Next.js 14 App Router, Supabase RLS, TypeScript estrito, Tailwind inline, Vitest. Sem lib de gráficos.

**Spec:** `06_Operacional/Prompts_Code/task-25-painel-consumo-01dez.md` (arquivo fora do app; tratar como fonte de verdade — a parte "Passo 2" e as respostas das 5 verificações de 01/12/2026).

## Global Constraints

- Estilo do projeto: sem ponto-e-vírgula, aspas simples, sem reformatar arquivos existentes (CLAUDE.md regra 7).
- Toda escrita precisa autorização digitada antes do push; produção = `main` (CLAUDE.md regras 2 e 3).
- Convenção do projeto: testes em `lib/`, sem `@testing-library`, FK pra `auth.users` nunca é join inline (FK pra `profiles` pode — é o caso aqui).
- Timezone das agregações mensais: `America/Sao_Paulo` (consistente com `fmtResetDate` em `lib/quota.ts`).
- Label "Equipe PennaJus" só para `role in ('admin','operador')`; `role='jurista_treinador'` mostra "Jurista Treinador"; `user_id` null mostra "—".
- Painel A usa `isPlatformStaff` (exclui trainer); Painel B usa o guard do layout `(advogado)` já existente.
- Nunca mostrar R$/USD/tokens/modelo no Painel B (jargão técnico, info financeira interna).
- Pricing em `lib/ai/pricing.ts` com constante USD/BRL comentada "atualizar manualmente" (API de câmbio é backlog).
- Actions de IA agregadas: `ai_generate_draft`, `ai_apply_adjustment`, `ai_read_process`.

## Review Focus

Entradas e modos de falha implícitos na spec que nenhum teste de outra feature exercita, e que um usuário real vai encontrar — mais provável primeiro. Cada linha vira teste na task indicada.

1. **Período com zero chamadas de IA** (escritório novo, ou início de mês): Painel A não pode dividir por zero ao calcular "% do total"; Painel B mostra "0 demandas usadas" sem quebrar a barra. → Tasks 3 e 4.
2. **Chamada histórica anterior a 01/12/2026** (sem `usage` em `new_data`): agregação conta como 1 operação mas soma 0 tokens, não propaga `undefined` pro cálculo de custo. → Task 3.
3. **Modelo desconhecido na tabela de pricing** (versão futura do Claude com id novo): `costFromUsage` cai em fallback do sonnet e segue, não trava a página. → Task 1.
4. **`audit_logs.user_id` null** (chamada da equipe PennaJus em modo suporte, ou execução por sistema): tabela por advogado mostra "—" e não quebra o join com `profiles`. → Task 3 e 5.
5. **Virada de mês America/Sao_Paulo vs UTC** (chamada às 22h de 30/11 em UTC vira 01/12 em SP): agregação de "este mês" classifica o evento no mês local, não UTC. → Task 3.

---

## File Structure

**Criar:**
- `lib/ai/pricing.ts` — tabela de preços por modelo + USD/BRL + `costFromUsage(usage, model)`.
- `lib/ai/pricing.test.ts` — testes puros.
- `lib/consumo/queries.ts` — `fetchUsageEvents(db, { from, to, orgId? })` que retorna linhas cruas de `audit_logs`.
- `lib/consumo/aggregates.ts` — funções puras: `toKpis`, `byOrganization`, `byModel`, `byOperation`, `byUser`, `dailySeries`, `monthlySeries`.
- `lib/consumo/aggregates.test.ts` — bateria TDD.
- `lib/consumo/types.ts` — tipos compartilhados (`UsageEvent`, `KpiBlock`, `OrgBreakdownRow`, etc).
- `components/consumo/VerticalBars.tsx` — gráfico de barras verticais CSS puro, reutilizável.
- `components/consumo/HorizontalBars.tsx` — breakdown por categoria (SVG/CSS).
- `app/(admin)/admin/consumo/page.tsx` — Painel A (staff).
- `app/(advogado)/consumo/page.tsx` — Painel B (escritório).

**Modificar:**
- `components/layout/AdminSidebar.tsx` — adicionar item "Consumo" no grupo "Relatórios".
- `components/layout/AdminMobileNav.tsx` — espelhar o item (se o padrão exigir).
- `app/(advogado)/dashboard/page.tsx` — card/link "Seu consumo" apontando pra `/consumo`.

---

## Task 1: Pricing e cálculo de custo

**Files:**
- Create: `lib/ai/pricing.ts`
- Create: `lib/ai/pricing.test.ts`

**Interfaces:**
- Consumes: `ClaudeUsage` de `@/lib/ai/claude`.
- Produces:
  - `AI_PRICING_USD_PER_MILLION: Record<string, { input: number; output: number; cacheWrite?: number; cacheRead?: number }>`
  - `USD_BRL: number` (constante exportada com comentário "atualizar manualmente").
  - `costFromUsage(usage: ClaudeUsage, model: string): { usdCents: number; brlCents: number; modelMatched: string }`
  - Fallback: modelo não listado cai em `claude-sonnet-5` e `modelMatched` reflete o fallback.

- [ ] **Step 1: Write failing tests**

Arquivo `lib/ai/pricing.test.ts` com os seguintes casos (nomes e assertions):

```ts
describe('costFromUsage', () => {
  it('calcula custo em USD e BRL para claude-sonnet-5 com usage simples')
  it('inclui cache_creation e cache_read no input conforme política de pricing')
  it('modelo desconhecido cai em claude-sonnet-5 e sinaliza modelMatched como fallback')
  it('usage zerado devolve 0/0 sem NaN')
  it('converte USD para BRL usando a constante USD_BRL')
})
```

Valores numéricos exatos nos asserts (usar os preços atuais do Sonnet 5: input 3.00, output 15.00 por M; `USD_BRL = 5.50`). Teste do fallback usa `model: 'claude-opus-99'`.

- [ ] **Step 2: Run test, verify fail**

Run: `npx vitest run lib/ai/pricing.test.ts`
Expected: FAIL — módulo não existe.

- [ ] **Step 3: Implement `lib/ai/pricing.ts`**

Cabeçalho em comentário: "Pricing e conversão. `USD_BRL` é constante — atualizar manualmente quando a taxa variar significativamente. Backlog: integração com API de câmbio. Modelo desconhecido cai em claude-sonnet-5."

Exportar:
- `AI_PRICING_USD_PER_MILLION` com uma entrada `'claude-sonnet-5'`.
- `USD_BRL = 5.50`.
- `costFromUsage` que soma `input_tokens + cache_creation_input_tokens + cache_read_input_tokens` como input tributável, multiplica pelo preço, converte via `USD_BRL`, devolve centavos arredondados.

- [ ] **Step 4: Run test, verify pass**

Run: `npx vitest run lib/ai/pricing.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/ai/pricing.ts lib/ai/pricing.test.ts
git commit -m "feat(consumo): tabela de pricing e costFromUsage

Task #25 passo 2 (1/6). Constante USD/BRL + preço por modelo +
cálculo com fallback para claude-sonnet-5.

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Task 2: Query de eventos de consumo

**Files:**
- Create: `lib/consumo/queries.ts`
- Create: `lib/consumo/types.ts`
- Create: `lib/consumo/queries.test.ts`

**Interfaces:**
- Consumes: `createServiceClient`/`createClient` de `@/lib/supabase/server`.
- Produces:
  - `UsageEvent` type em `types.ts`: `{ id, organization_id, user_id, action, entity_id, created_at, model, usage: ClaudeUsage, demand_id, cost_cents? }`.
  - `fetchUsageEvents(db, params: { from: Date; to: Date; orgId?: string }): Promise<UsageEvent[]>` em `queries.ts`.
  - Filtra `action IN ('ai_generate_draft','ai_apply_adjustment','ai_read_process')`.
  - Lê `new_data->usage`, `new_data->model`, `new_data->demand_id`, `new_data->cost_cents` com defaults seguros (usage zerado se faltar).

- [ ] **Step 1: Write failing tests** (usar `FakeDb` de `@/lib/test-utils/fake-supabase`)

```ts
describe('fetchUsageEvents', () => {
  it('retorna só rows com action ai_* dentro do range')
  it('normaliza usage ausente para zeros (linhas pré-Task #25 passo 1)')
  it('filtra por organization_id quando orgId é passado')
  it('retorna array vazio quando não há eventos no range')
})
```

- [ ] **Step 2: Verify fail**

Run: `npx vitest run lib/consumo/queries.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `types.ts` e `queries.ts`**

Assinatura exata acima. A query usa `.gte('created_at', from.toISOString()).lt('created_at', to.toISOString())` e `.in('action', [...])`. Normalização de usage ausente reutiliza o shape de `ClaudeUsage` (4 campos zerados).

- [ ] **Step 4: Verify pass**

Run: `npx vitest run lib/consumo/queries.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/consumo/types.ts lib/consumo/queries.ts lib/consumo/queries.test.ts
git commit -m "feat(consumo): fetchUsageEvents lê audit_logs com usage

Task #25 passo 2 (2/6). Query filtra actions de IA, normaliza usage
ausente para zeros (compat com linhas anteriores ao primeiro deploy
de hoje).

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Task 3: Agregações puras

**Files:**
- Create: `lib/consumo/aggregates.ts`
- Create: `lib/consumo/aggregates.test.ts`

**Interfaces:**
- Consumes: `UsageEvent[]` da Task 2 e `costFromUsage` da Task 1.
- Produces, todas puras sobre `UsageEvent[]`:
  - `toKpis(events, usdBrl): { totalUsdCents; totalBrlCents; totalInputTokens; totalOutputTokens; pecasGeradas; averageBrlCentsPerPeca }` — "peças geradas" = eventos com `action in ('ai_generate_draft','ai_apply_adjustment')`.
  - `byOrganization(events, orgLookup: Map<id, name>): OrgBreakdownRow[]` ordenado por custo desc; `% do total` calculado.
  - `byModel(events): { model; inputTokens; outputTokens; brlCents }[]`.
  - `byOperation(events): { action: 'ai_generate_draft'|'ai_apply_adjustment'|'ai_read_process'; count; brlCents; percentOfTotal }[]`.
  - `byUser(events, userLookup: Map<id, { name: string; role: string | null }>): { userId: string|null; display: string; count; lastActivity: Date|null }[]` — `display` = "Jurista Treinador" se role='jurista_treinador', "Equipe PennaJus" se role in ('admin','operador'), nome real caso contrário, "—" se `userId === null`.
  - `dailySeries(events, tz: 'America/Sao_Paulo'): { day: string; brlCents: number; count: number }[]` — bucket por dia local, não UTC. Preenche dias sem eventos com zero dentro do range.
  - `monthlySeries(events, tz, monthsBack: number): { month: string; count: number }[]` — para o Painel B (créditos, não R$).

- [ ] **Step 1: Write failing tests**

Casos obrigatórios (nomes e assertions):

```ts
describe('toKpis', () => {
  it('soma input+output+cache tokens, converte USD->BRL via USD_BRL')
  it('período vazio devolve zeros sem NaN (Review Focus #1)')
  it('average por peça quando pecasGeradas=0 devolve 0 (não NaN)')
  it('ignora ai_read_process em pecasGeradas mas soma em custo')
})

describe('byOrganization', () => {
  it('ordena por brlCents desc e calcula percentOfTotal')
  it('organização sem nome no lookup aparece como "Sem nome"')
})

describe('byUser', () => {
  it('rotula role jurista_treinador como "Jurista Treinador"')
  it('rotula role admin/operador como "Equipe PennaJus"')
  it('user_id null vira display "—" e lastActivity preservado (Review Focus #4)')
})

describe('dailySeries', () => {
  it('bucketiza por dia em America/Sao_Paulo, não UTC')
  it('evento às 22h UTC de 30/11 cai no dia 30/11 local (não 01/12) (Review Focus #5)')
  it('dias sem eventos aparecem com count=0 dentro do range')
})

describe('tolerância a legado', () => {
  it('evento com usage zerado conta 1 operação mas soma 0 tokens (Review Focus #2)')
  it('modelo desconhecido cai em fallback do pricing (Review Focus #3)')
})
```

- [ ] **Step 2: Verify fail**

Run: `npx vitest run lib/consumo/aggregates.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

Timezone em `dailySeries`: usar `Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)` para extrair `YYYY-MM-DD` local. É a mesma técnica usada em `lib/quota.ts` via `toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })`.

Para `byUser`, o `display` segue a tabela decidida na Review Focus:
- `role === 'jurista_treinador'` → `'Jurista Treinador'`
- `role === 'admin' || role === 'operador'` → `'Equipe PennaJus'`
- outro role com nome → `profile.full_name`
- `userId === null` → `'—'`

- [ ] **Step 4: Verify pass**

Run: `npx vitest run lib/consumo/aggregates.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/consumo/aggregates.ts lib/consumo/aggregates.test.ts
git commit -m "feat(consumo): funcoes puras de agregacao + series diaria

Task #25 passo 2 (3/6). KPIs, breakdown por org/modelo/operacao/usuario,
serie diaria com bucket em America/Sao_Paulo. Tolerante a usage ausente
e modelo desconhecido.

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Task 4: Painel A — `/admin/consumo`

**Files:**
- Create: `app/(admin)/admin/consumo/page.tsx`
- Create: `components/consumo/VerticalBars.tsx`
- Create: `components/consumo/HorizontalBars.tsx`
- Modify: `components/layout/AdminSidebar.tsx` (grupo "Relatórios")
- Modify: `components/layout/AdminMobileNav.tsx` (se espelhar o sidebar for o padrão — verificar no momento da task)

**Interfaces:**
- Consumes: `fetchUsageEvents`, `toKpis`, `byOrganization`, `byModel`, `byOperation`, `dailySeries` das Tasks 1-3.
- `<VerticalBars data={{ day: string; value: number }[]} valueLabel="R$ {v}" />` — barras verticais CSS puras, altura proporcional, label no topo em hover (CSS tooltip).
- `<HorizontalBars rows={{ label: string; value: number; percent: number; display?: string }[]} />` — barras horizontais no mesmo padrão de `/admin/metricas` (reusa estilo).
- Produces: nenhum export externo além da rota.

**Permissão:** redireciona igual às telas financeiras existentes:
```ts
if (!profile || (profile.role !== 'operador' && profile.role !== 'admin'))
  redirect(profile?.role === 'jurista_treinador' ? '/admin' : '/dashboard')
```

**Query range default:** mês corrente America/Sao_Paulo. Filtro de período via querystring (`?periodo=mes-atual|mes-passado|3meses|ciclo`) — MVP: `mes-atual` e `mes-passado` só; `3meses` e `ciclo` ficam como TODOs comentados se o tempo apertar (não bloqueiam).

- [ ] **Step 1: Write failing tests (componente)**

`components/consumo/VerticalBars.test.tsx` (sem @testing-library, usar o padrão do projeto — renderização por string match em `vitest`):

```ts
describe('VerticalBars', () => {
  it('renderiza N barras com altura proporcional ao maior valor')
  it('tooltip label usa formatter valueLabel')
  it('array vazio renderiza mensagem "sem dados no periodo"')
})
```

`components/consumo/HorizontalBars.test.tsx`:

```ts
describe('HorizontalBars', () => {
  it('ordena do maior percent para o menor')
  it('mostra display quando presente, senao label cru')
})
```

- [ ] **Step 2: Verify fail**

Run: `npx vitest run components/consumo/`
Expected: FAIL.

- [ ] **Step 3: Implement componentes + página**

Componentes: SVG+CSS puro, mesmo esquema de cor do `/admin/metricas` (dourado `#d4af37`, cards `#0d1f38`, fundo `#060f1e`).

Estrutura da página:
1. Header: "Consumo de Agentes IA — Equipe PennaJus" + filtro de período.
2. Row de KPIs (4 cards): Custo R$, Total tokens, Peças geradas, Custo médio/peça.
3. Row: `VerticalBars` com `dailySeries` (altura cresce com R$ do dia).
4. Row (2 colunas): `HorizontalBars` por organização | `HorizontalBars` por modelo + por operação empilhados.

Sidebar: adicionar `{ href: '/admin/consumo', label: 'Consumo', icon: Activity }` no grupo "Relatórios" entre "Relatórios" e "Auditoria & Logs".

- [ ] **Step 4: Verify pass**

Run: `npx vitest run components/consumo/`
Expected: PASS.

Run: `npx tsc --noEmit`
Expected: 0 erros.

- [ ] **Step 5: Commit**

```bash
git add app/\(admin\)/admin/consumo components/consumo components/layout/AdminSidebar.tsx components/layout/AdminMobileNav.tsx
git commit -m "feat(consumo): painel A staff em /admin/consumo

Task #25 passo 2 (4/6). KPIs em R$, breakdown por organizacao/modelo/
operacao, barras verticais do consumo diario. SVG+CSS puro, sem lib
nova. Trainer NAO acessa (redireciona pra /admin).

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Task 5: Painel B — `/consumo` do escritório

**Files:**
- Create: `app/(advogado)/consumo/page.tsx`
- Modify: `app/(advogado)/dashboard/page.tsx` (adicionar card/link "Seu consumo")

**Interfaces:**
- Consumes: `fetchUsageEvents`, `toKpis`, `byUser`, `monthlySeries`, `getDemandUsage` (de `lib/quota.ts`).
- Produces: nenhum export externo.

**Permissão:** guard do layout `(advogado)` já exclui staff pleno e trainer (redireciona pra `/admin`). Não precisa guard adicional.

**Dados exibidos (sem R$/tokens/modelo):**
1. Barra do plano (reusa `getDemandUsage`): "45 de 60 demandas usadas neste ciclo · renova em 15/12". Cores verde/amarelo/vermelho em 70/90/100%.
2. KPIs: Demandas no mês · Peças com ajuste · % com ajuste · Ajustes médios por peça.
3. Tabela por advogado/assistente (usar `byUser` filtrado pela própria org): Nome · peças geradas · ajustes · última atividade.
4. Histórico mensal (`monthlySeries`, 6 meses, em DEMANDAS não R$): `VerticalBars` reutilizado com `valueLabel="{v} demandas"`.

- [ ] **Step 1: Write failing tests (lib)**

Agrupador específico do Painel B em `lib/consumo/escritorio.ts` + testes. Função:

```ts
summarizeEscritorio(events: UsageEvent[]): {
  demandasNoMes: number
  pecasComAjuste: number
  percentComAjuste: number
  ajustesMediosPorPeca: number
}
```

Testes em `lib/consumo/escritorio.test.ts`:

```ts
describe('summarizeEscritorio', () => {
  it('conta demandas distintas (via demand_id) com pelo menos 1 ai_generate_draft')
  it('pecasComAjuste conta demand_ids que tiveram ao menos 1 ai_apply_adjustment')
  it('ajustesMediosPorPeca ignora demandas sem ajuste no denominador? (decisao: inclui todas no denom)')
  it('periodo vazio nao gera NaN')
})
```

- [ ] **Step 2: Verify fail**

Run: `npx vitest run lib/consumo/escritorio.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `escritorio.ts` + página + link no dashboard**

Card no `/dashboard`: dentro da row de stats existente, adicionar 4º card "Seu consumo" com ícone `Activity`, texto curto ("Ver demandas usadas e histórico") e `<Link href="/consumo">`.

Página `/consumo`: layout análogo ao `/admin/consumo` mas com Painel B.

- [ ] **Step 4: Verify pass**

Run: `npx vitest run lib/consumo/escritorio.test.ts && npx tsc --noEmit`
Expected: PASS + 0 erros.

- [ ] **Step 5: Commit**

```bash
git add app/\(advogado\)/consumo app/\(advogado\)/dashboard/page.tsx lib/consumo/escritorio.ts lib/consumo/escritorio.test.ts
git commit -m "feat(consumo): painel B escritorio em /consumo + link no dashboard

Task #25 passo 2 (5/6). Barra do plano (reusa org_demand_usage), KPIs
em demandas (sem R\$/tokens), tabela por advogado, historico 6 meses.
Link no dashboard aponta pra ca.

Co-Authored-By: Claude Opus 4.7 <noreply@anthropic.com>"
```

---

## Task 6: Smoke test e validação final

**Files:**
- Modify: (nenhum — só validação)

**Interfaces:** verificação ponta-a-ponta antes de pedir autorização de push.

- [ ] **Step 1: Suite completa**

Run: `npx vitest run`
Expected: todos os testes verdes (os 403 anteriores + ~25 novos ≈ 428+).

- [ ] **Step 2: TypeScript**

Run: `npx tsc --noEmit`
Expected: 0 erros.

- [ ] **Step 3: Teste manual (Franco em localhost)**

Checklist pra Franco:
1. Login como `admin`/`operador` → sidebar mostra "Consumo" em Relatórios → `/admin/consumo` abre, barras aparecem com dados reais do dia (desde `efcf054` em produção, ou zero se localhost não tem dados).
2. Login como `jurista_treinador` (gabriel@pennajus.com) → `/admin/consumo` redireciona pra `/admin` (sem acesso).
3. Login como advogado/admin do escritório → `/dashboard` mostra card "Seu consumo" → clicar leva pra `/consumo` → barra do plano bate com `/admin/planos`.
4. Mudar `?periodo=mes-passado` na URL → KPIs e barras recalculam.
5. Devtools Network: nenhum request pra API externa de câmbio; nenhum JS de biblioteca de gráficos no bundle.

- [ ] **Step 4: Autorização de push**

Esperar: `autorizo push main task #25 passo 2` digitado pelo Franco.

- [ ] **Step 5: Push**

```bash
git push origin main
```

E então acompanhar o deploy no Vercel.

---

## Self-Review

1. **Spec coverage:**
   - Painel A com KPIs/breakdown/gráfico → Task 4 ✅
   - Painel B com barra do plano/KPIs/por advogado/histórico → Task 5 ✅
   - Pricing centralizado com USD/BRL manual → Task 1 ✅
   - Guard trainer não vê Painel A → Task 4 ✅
   - Labels corretos (Jurista Treinador, Equipe PennaJus) → Task 3 ✅
   - Sem R$/tokens/modelo no Painel B → Task 5 ✅
   - SVG+CSS puro, sem lib nova → Tasks 4 e 5 ✅
   - Filtro de período → Task 4 (MVP mes-atual/mes-passado; 3meses/ciclo marcados como TODO) — spec pede 4 opções, decidi reduzir pra 2 no MVP. **Franco precisa validar isso ao revisar o plano.**

2. **Step scan:** assinaturas exatas em cada task, teste nomes concretos, só adiciona corpo onde o algoritmo precisa (timezone bucket).

3. **Type consistency:** `UsageEvent` definido em Task 2, consumido em Tasks 3, 4, 5 com o mesmo nome. `ClaudeUsage` reutilizado do Passo 1.

4. **Review Focus:** 5 pontos, cada um mapeado a teste(s) em Task 3 (3 primeiros) ou Tasks 3+5 (user_id null e timezone).

5. **Proportion:** plano com ~6 tasks, cada uma 5 steps. Nenhum corpo de função transcrito; só assinatura + teste + algoritmo onde é de fato necessário.

---

## Pontos pro Franco revisar antes de executar

- **Filtro de período:** OK cortar `3meses` e `ciclo` pro MVP? Ou mantém os 4?
- **Card no dashboard:** virar o 4º card (mudar grid de 3→4) ou colocar numa row separada abaixo dos stats?
- **Cor do ícone "Consumo" no sidebar:** `TrendingUp` (como Métricas) já está usado; sugiro `Activity` (lucide-react) — ok?
- **Nome da rota do Painel B:** `/consumo` combinado, mas se preferir `/escritorio/consumo` ou `/meu-consumo` fala agora.
