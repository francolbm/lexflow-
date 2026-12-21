-- v2_7a rollback. Ordem importa por causa da FK circular.
begin;
alter table if exists public.trainer_gaps drop constraint if exists trainer_gaps_gap_contribution_fk;
drop table if exists public.gap_contributions;
drop table if exists public.trainer_gaps;
drop function if exists public.is_demand_owner(uuid);
commit;
