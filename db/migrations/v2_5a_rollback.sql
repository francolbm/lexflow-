-- Rollback de v2_5a — remove a RPC org_demand_usage_for_month.
-- A página /consumo volta a usar só org_demand_usage (ciclo corrente),
-- então o filtro "Mês passado" para de mostrar barra coerente, mas nada
-- quebra: o `getDemandUsageForMonth` do app faz maybeSingle() e aceita null.

begin;

drop function if exists public.org_demand_usage_for_month(uuid, int, int);

commit;
