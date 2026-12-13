-- v2_5a — RPC que devolve consumo de demandas de UM mês específico.
--
-- Usada pela página /consumo quando o usuário filtra "Mês passado": a barra
-- "Plano do escritório" precisa mostrar quantas demandas foram CRIADAS naquele
-- mês, não o ciclo corrente.
--
-- Regra "pula equipe PennaJus" (profiles.role in ('admin','operador')) espelha
-- o trigger trg_consume_demand_quota, pra não divergir da contagem oficial.
--
-- SECURITY DEFINER + search_path fixo + REVOKE FROM PUBLIC seguem o padrão
-- de v2_4a_security_hardening.sql.

begin;

create or replace function public.org_demand_usage_for_month(org uuid, y int, m int)
returns table(used int, quota int, period_start timestamptz, resets_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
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
    s.demands_limit as quota,
    b.start_ts as period_start,
    b.end_ts   as resets_at
  from subscriptions s, bounds b
  where s.organization_id = org
    and (is_org_member(org) or is_platform_staff())
$$;

-- Supabase concede EXECUTE a anon+authenticated por default privileges, então
-- revoke from public NÃO basta: precisa revogar de anon explicitamente pra
-- alinhar com org_demand_usage (hardening v2_4a).
revoke execute on function public.org_demand_usage_for_month(uuid, int, int) from public;
revoke execute on function public.org_demand_usage_for_month(uuid, int, int) from anon;
grant  execute on function public.org_demand_usage_for_month(uuid, int, int) to authenticated;

commit;
