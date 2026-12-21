-- v2_7a — Canal de Lacunas Fase 1-A: trainer_gaps + gap_contributions + is_demand_owner.
--
-- Spec: docs/superpowers/specs/2026-12-16-canal-lacunas-jurista-treinador-design.md
-- Depende de: pgvector (v2_6a), public.is_legal_trainer(), public.has_org_role(uuid, app_role[]).
-- Dependência circular trainer_gaps <-> gap_contributions: trainer_gaps é criada
-- primeiro sem a FK para gap_contributions; a FK entra por ALTER TABLE no fim.

begin;

set local search_path = public, extensions;

-- ============================================================
-- (1) trainer_gaps
-- ============================================================
create table if not exists public.trainer_gaps (
  id uuid primary key default gen_random_uuid(),
  demand_id uuid not null references public.demands(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  trecho_recusado text not null check (btrim(trecho_recusado) <> ''),
  reason text not null check (reason in ('low_retrieval', 'no_anchor', 'high_uncertainty')),
  retrieval_scores jsonb not null default '{}'::jsonb,
  advogado_action text not null default 'pending'
    check (advogado_action in ('pending', 'adapted', 'written_free', 'ignored')),
  gap_contribution_id uuid,
  trainer_response text,
  trainer_response_at timestamptz,
  status text not null default 'open' check (status in ('open', 'answered')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- ============================================================
-- (2) gap_contributions
-- ============================================================
create table if not exists public.gap_contributions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  demand_id uuid not null references public.demands(id) on delete cascade,
  trainer_gap_id uuid not null references public.trainer_gaps(id) on delete cascade,
  input_type text not null check (input_type in ('adapted', 'written_free')),
  input_text text not null check (btrim(input_text) <> ''),
  legal_area text,
  artigo_lei text,
  embedding extensions.vector(1024) not null,
  embedding_provider text not null,
  created_at timestamptz not null default now()
);

-- FK circular fechada aqui.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'trainer_gaps_gap_contribution_fk'
  ) then
    alter table public.trainer_gaps
      add constraint trainer_gaps_gap_contribution_fk
      foreign key (gap_contribution_id)
      references public.gap_contributions(id) on delete set null;
  end if;
end $$;

-- ============================================================
-- (3) Índices
-- ============================================================
create index if not exists gap_contributions_org_idx
  on public.gap_contributions (organization_id);

create index if not exists gap_contributions_embedding_hnsw
  on public.gap_contributions
  using hnsw (embedding extensions.vector_cosine_ops);

create index if not exists trainer_gaps_status_idx
  on public.trainer_gaps (status, created_at desc);

create index if not exists trainer_gaps_demand_idx
  on public.trainer_gaps (demand_id);

-- ============================================================
-- (4) is_demand_owner(demand_id)
-- ============================================================
-- "Dono" = advogado atribuído (demands.assigned_lawyer_id). Demandas sem
-- advogado atribuído: só o trainer enxerga (decisão 21/12/2026).
-- (demands não tem coluna responsavel_id; confirmado em produção 21/12/2026.)
create or replace function public.is_demand_owner(demand_id uuid)
returns boolean
language sql
stable
security definer
set search_path = 'public'
as $$
  select exists (
    select 1
      from public.demands d
     where d.id = demand_id
       and d.assigned_lawyer_id = (select auth.uid())
  );
$$;

-- anon recebe EXECUTE via default privileges: revoke explícito (lição v2_4a/v2_5a).
revoke all on function public.is_demand_owner(uuid) from public, anon;
grant execute on function public.is_demand_owner(uuid) to authenticated, service_role;

-- ============================================================
-- (5) RLS
-- ============================================================
alter table public.gap_contributions enable row level security;
alter table public.trainer_gaps enable row level security;

-- Projeto não tem helper public.current_organization_id(); padrão adotado nas
-- RLS existentes (clients, deliveries, comments) é has_org_role(org_id, roles[]).
-- Usamos a mesma assinatura aqui.
drop policy if exists gap_contributions_select_own_org on public.gap_contributions;
create policy gap_contributions_select_own_org
  on public.gap_contributions
  for select
  to authenticated
  using (public.has_org_role(organization_id, ARRAY['admin'::app_role, 'lawyer'::app_role, 'assistant'::app_role]));

drop policy if exists gap_contributions_insert_own_org on public.gap_contributions;
create policy gap_contributions_insert_own_org
  on public.gap_contributions
  for insert
  to authenticated
  with check (public.has_org_role(organization_id, ARRAY['admin'::app_role, 'lawyer'::app_role, 'assistant'::app_role]));

drop policy if exists trainer_gaps_select_staff_or_owner on public.trainer_gaps;
create policy trainer_gaps_select_staff_or_owner
  on public.trainer_gaps
  for select
  to authenticated
  using ((select public.is_legal_trainer()) or public.is_demand_owner(demand_id));

-- INSERT em trainer_gaps: sem policy para authenticated (service_role contorna RLS).

-- NOTA: RLS restringe LINHAS, não COLUNAS. As duas policies abaixo liberam a
-- linha inteira; a regra "advogado só altera advogado_action + gap_contribution_id"
-- e "trainer só altera trainer_response + trainer_response_at + status" é
-- imposta nas rotas de API (Tasks 4 e 7), não aqui.
drop policy if exists trainer_gaps_update_owner on public.trainer_gaps;
create policy trainer_gaps_update_owner
  on public.trainer_gaps
  for update
  to authenticated
  using (public.is_demand_owner(demand_id))
  with check (public.is_demand_owner(demand_id));

drop policy if exists trainer_gaps_update_trainer on public.trainer_gaps;
create policy trainer_gaps_update_trainer
  on public.trainer_gaps
  for update
  to authenticated
  using ((select public.is_legal_trainer()))
  with check ((select public.is_legal_trainer()));

comment on table public.trainer_gaps is
  'Canal de Lacunas: trechos que a Pena recusou redigir (retrieval fraco / sem âncora). Insert só via service_role.';
comment on table public.gap_contributions is
  'Canal de Lacunas: contribuição do advogado (adaptada ou livre) vetorizada para futuro RAG por organização.';

commit;
