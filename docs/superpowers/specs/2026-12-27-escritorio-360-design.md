# Escritório 360° — Design

**Data:** 27/12/2026
**Status:** Aprovado por Franco em 27/12/2026 (brainstorm desta data)
**Objetivo:** Dar ao suporte PennaJus uma página única por escritório que resolve 4 das 7 dores de suporte identificadas antes do piloto 20/01/2027.

## Intent

Hoje, quando um cliente liga pedindo ajuda, o suporte (staff PennaJus: operador + admin) precisa pular entre 3-4 telas pra juntar o quadro do escritório. Esta feature consolida tudo numa só.

## Goals

- Uma rota `app/(admin)/admin/escritorios/[id]/page.tsx` que mostra em uma tela: dados cadastrais, assinatura (com uso), membros, últimas demandas, timeline de eventos, e notas internas do suporte.
- Duas ações manuais de suporte disponíveis nessa tela: conceder N demandas extras no mês corrente e resetar a senha do dono do escritório.
- Notas internas persistentes por escritório, visíveis apenas ao staff PennaJus.

## Non-goals

- Impersonate (ver como o usuário) — pós-piloto, por risco jurídico.
- Status de entrega de e-mail (bounces) — pós-piloto, depende de integração com provedor SMTP.
- Busca global no admin — fica na backlog; pode entrar entre este projeto e o Flip Switch Day se sobrar tempo.
- Trial / planos manuais — fora de escopo; grants são pontuais por mês, não alteram o plano.

## Anti-goals

- Nenhuma ação manual pode criar estado que o Stripe desconheça (não mexer em `subscriptions.demands_limit` à mão — grants ficam em tabela própria e somam só no cálculo do `getDemandUsage`).
- Notas internas nunca vazam pro escritório cliente.
- Reset de senha não revela senha nova no admin; manda link pro e-mail do dono.

## Constraints

- Banco único em produção (regra 1 do CLAUDE.md): toda migration precisa de autorização digitada.
- Push na main publica (regra 3): deploy final precisa de autorização digitada.
- Testes em `lib/` sem `@testing-library`, sem ponto-e-vírgula, aspas simples (convenções PennaJus).
- Audit log obrigatório pras ações manuais e pras notas internas.
- Só staff PennaJus (role = 'operador' ou 'admin') acessa — reuso do `canAccessAdminPanel(role)` já existente.

## Approaches

Dois caminhos considerados:

**A. Grants de demandas como coluna extra em `subscriptions`** — adicionar `bonus_demands int default 0` e zerar quando o período vira. Mais simples, mas: perde o histórico (impossível auditar quando/por quê foi dado), e colide com o cálculo de período do [[migration-v2-5a-plano-escritorio-por-mes]] que já considera reset mensal via `period_start/period_end`.

**B. Tabela `demand_grants` dedicada (ESCOLHIDA)** — cada grant é uma linha com `(org_id, amount, reason, granted_by, period_year, period_month, created_at)`. O `getDemandUsage` soma grants do período corrente ao limite. Mantém histórico, audita naturalmente, isola o conceito.

Escolho B porque suporte quer explicar "esse mês demos +5 pro escritório X porque teve bug Y" semanas depois, e porque é o pattern mais limpo pra integrar com `getDemandUsage` existente sem mexer no Stripe.

## Decisões técnicas

**Migrations (`db/migrations/v2_9a_escritorio_360.sql`):**

```sql
-- Notas internas por escritório, visíveis só a staff PennaJus
create table public.org_support_notes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  author_user_id uuid not null,  -- FK pra auth.users não faz join inline (convenção PennaJus)
  body text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.org_support_notes (organization_id, created_at desc);

-- Grants de demandas extras no mês
create table public.demand_grants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  amount int not null check (amount > 0 and amount <= 100),
  reason text not null check (length(trim(reason)) > 0),
  granted_by uuid not null,  -- FK pra auth.users, idem
  period_year int not null,
  period_month int not null check (period_month between 1 and 12),
  created_at timestamptz not null default now()
);
create index on public.demand_grants (organization_id, period_year, period_month);

alter table public.org_support_notes enable row level security;
alter table public.demand_grants enable row level security;

-- RLS: só staff PennaJus (is_platform_staff() já existe no DB)
create policy "org_support_notes staff read"  on public.org_support_notes for select using (public.is_platform_staff());
create policy "org_support_notes staff write" on public.org_support_notes for insert with check (public.is_platform_staff() and author_user_id = auth.uid());
create policy "org_support_notes staff delete" on public.org_support_notes for delete using (public.is_platform_staff());

create policy "demand_grants staff read"  on public.demand_grants for select using (public.is_platform_staff());
create policy "demand_grants staff write" on public.demand_grants for insert with check (public.is_platform_staff() and granted_by = auth.uid());
```

**Integração com quota (SQL, não TS):**
A cota NÃO é calculada no TypeScript — vem das RPC `org_demand_usage(org)` e `org_demand_usage_for_month(org, y, m)`. Ambas serão alteradas pra somar `demand_grants.amount` do período correspondente ao campo `quota` retornado. `lib/quota.ts` não muda (continua lendo o `quota` já composto). Alteração das RPCs faz parte da mesma migration `v2_9a`.

**Rotas:**
- `app/(admin)/admin/escritorios/[id]/page.tsx` — server component, roda queries em paralelo, redireciona pra `/dashboard` se não for staff
- `app/api/admin/organizations/[id]/notes/route.ts` — POST cria nota, DELETE remove (via `?noteId=`)
- `app/api/admin/organizations/[id]/grant-demands/route.ts` — POST cria grant
- `app/api/admin/organizations/[id]/reset-password/route.ts` — POST dispara `resetPasswordForEmail` pro dono

**UI (todas em `components/admin/escritorio/`):**
- `OrgHeader.tsx` — nome, CNPJ, plano badge, status, data cadastro
- `OrgSubscriptionCard.tsx` — demandas usadas/limite (já com grants), próxima renovação, botão "conceder +N demandas", botão "resetar senha do dono"
- `OrgMembersSection.tsx` — reuso da lista de membros já existente, embutida
- `OrgRecentDemandsSection.tsx` — últimas 10 demandas com link pra `/admin/demandas/[id]`
- `OrgTimelineSection.tsx` — audit_logs dos últimos 30 dias filtrados por `organization_id`
- `OrgNotesSection.tsx` — form pra criar nota (textarea + botão) + lista com delete inline
- `ConcederDemandasDialog.tsx` — usa ConfirmDialog pattern PennaJus, campos amount + reason
- `ResetSenhaDialog.tsx` — ConfirmDialog tone='danger', confirma antes de disparar

**Audit log actions novas:**
- `support_note_created`, `support_note_deleted`
- `demand_grant_created`
- `owner_password_reset_sent`

Todas carregam `organization_id` no `new_data`.

**Breadcrumb/nav:** o card de escritório em `/admin/escritorios` passa a linkar pra `/admin/escritorios/[id]` em vez de `/admin/escritorios/[id]/membros`; `/membros` vira sub-aba dentro da nova página (ou linka de volta).

## O que fica para o builder

- Decidir se `is_staff()` precisa ser criada no DB junto da migration.
- Escolher ícones lucide-react pra cada seção.
- Formatação de timeline (agrupar por dia? mostrar ícone por action?) — fica a critério, só precisa ficar legível.
- Pagination de audit_logs: default últimos 30 dias, se vier mais que 100 linhas limitar a 50 com "ver mais" (ou não — avaliar no implementador).

## Plano de execução

Depois da aprovação deste doc:
1. Abrir ticket de plano via `superpowers:writing-plans`.
2. Franco digita "autorizo migration v2_9a" antes da migration.
3. Franco digita "autorizo push escritório 360" antes do push.

Estimativa: 2-3 dias de implementação + review antes do smoke test 12/01.
