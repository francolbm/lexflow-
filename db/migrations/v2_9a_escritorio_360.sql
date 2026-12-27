-- v2_9a: Escritório 360°
-- Duas tabelas novas (notas internas + grants de demandas) + reescrita das duas RPCs
-- de cota pra somar grants do período correspondente ao quota retornado.

begin;

-- 1) Notas internas por escritório — visíveis apenas a staff PennaJus
create table public.org_support_notes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  author_user_id uuid not null,
  body text not null check (length(trim(body)) > 0 and length(body) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index org_support_notes_org_idx on public.org_support_notes (organization_id, created_at desc);

-- 2) Grants de demandas extras no mês
create table public.demand_grants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  amount int not null check (amount between 1 and 100),
  reason text not null check (length(trim(reason)) > 0 and length(reason) <= 500),
  granted_by uuid not null,
  period_year int not null check (period_year between 2026 and 2100),
  period_month int not null check (period_month between 1 and 12),
  created_at timestamptz not null default now()
);
create index demand_grants_org_period_idx on public.demand_grants (organization_id, period_year, period_month);

-- 3) RLS
alter table public.org_support_notes enable row level security;
alter table public.demand_grants enable row level security;

create policy "org_support_notes staff read"
  on public.org_support_notes for select
  using (public.is_platform_staff());

create policy "org_support_notes staff insert"
  on public.org_support_notes for insert
  with check (public.is_platform_staff() and author_user_id = auth.uid());

create policy "org_support_notes staff delete"
  on public.org_support_notes for delete
  using (public.is_platform_staff());

create policy "demand_grants staff read"
  on public.demand_grants for select
  using (public.is_platform_staff());

create policy "demand_grants staff insert"
  on public.demand_grants for insert
  with check (public.is_platform_staff() and granted_by = auth.uid());

-- 4) Reescrever org_demand_usage somando grants do mês corrente ao quota.
--    O mês corrente é derivado de p.start (quota_period_start da sub), convertido
--    para America/Sao_Paulo para casar com o (period_year, period_month) dos grants.
create or replace function public.org_demand_usage(org uuid)
returns table(used integer, quota integer, period_start timestamptz, resets_at timestamptz)
language sql stable security definer set search_path to 'public'
as $function$
  select
    case when s.usage_period_start = p.start then s.demands_used else 0 end as used,
    s.demands_limit + coalesce((
      select sum(g.amount)::int
        from public.demand_grants g
       where g.organization_id = org
         and g.period_year  = extract(year  from p.start at time zone 'America/Sao_Paulo')::int
         and g.period_month = extract(month from p.start at time zone 'America/Sao_Paulo')::int
    ), 0) as quota,
    p.start,
    p.start + interval '1 month'
  from subscriptions s, lateral (select quota_period_start(s) as start) p
  where s.organization_id = org
    and (is_org_member(org) or is_platform_staff())
$function$;

-- 5) Reescrever org_demand_usage_for_month somando grants do (y, m) pedido.
create or replace function public.org_demand_usage_for_month(org uuid, y int, m int)
returns table(used integer, quota integer, period_start timestamptz, resets_at timestamptz)
language sql stable security definer set search_path to 'public'
as $function$
  with bounds as (
    select
      (make_date(y, m, 1)::timestamp at time zone 'America/Sao_Paulo') as start_ts,
      ((make_date(y, m, 1) + interval '1 month')::timestamp at time zone 'America/Sao_Paulo') as end_ts
  )
  select
    (select count(*)::int
       from demands d
       left join profiles p on p.id = d.created_by
       cross join bounds b
      where d.organization_id = org
        and d.created_at >= b.start_ts
        and d.created_at <  b.end_ts
        and coalesce(p.role::text, '') not in ('admin', 'operador')
    ) as used,
    s.demands_limit + coalesce((
      select sum(g.amount)::int
        from public.demand_grants g
       where g.organization_id = org
         and g.period_year = y
         and g.period_month = m
    ), 0) as quota,
    b.start_ts as period_start,
    b.end_ts   as resets_at
  from subscriptions s, bounds b
  where s.organization_id = org
    and (is_org_member(org) or is_platform_staff())
$function$;

commit;
