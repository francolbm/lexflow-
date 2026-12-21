-- v2_7a_canal_lacunas_fase_1a.test.sql
-- Rodar após aplicar a migration; cada SELECT deve retornar 1 linha.

-- 1. Tipo vector resolvido
select 'vector type OK' where 'extensions.vector'::regtype is not null;

-- 2. Tabelas
select 'gap_contributions exists' from pg_tables where schemaname = 'public' and tablename = 'gap_contributions';
select 'trainer_gaps exists' from pg_tables where schemaname = 'public' and tablename = 'trainer_gaps';

-- 3. RLS ligada
select 'gap_contributions RLS on' from pg_class
  where oid = 'public.gap_contributions'::regclass and relrowsecurity = true;
select 'trainer_gaps RLS on' from pg_class
  where oid = 'public.trainer_gaps'::regclass and relrowsecurity = true;

-- 4. Policies
select 'gap_contributions_select_own_org' from pg_policies where policyname = 'gap_contributions_select_own_org';
select 'gap_contributions_insert_own_org' from pg_policies where policyname = 'gap_contributions_insert_own_org';
select 'trainer_gaps_select_staff_or_owner' from pg_policies where policyname = 'trainer_gaps_select_staff_or_owner';
select 'trainer_gaps update policies = 2' from pg_policies
  where tablename = 'trainer_gaps' and cmd = 'UPDATE' having count(*) = 2;

-- 5. Função + grants (anon NÃO pode executar)
select 'is_demand_owner OK' from pg_proc where proname = 'is_demand_owner' and prosecdef;
select 'anon sem execute' where not has_function_privilege('anon', 'public.is_demand_owner(uuid)', 'execute');
select 'authenticated com execute' where has_function_privilege('authenticated', 'public.is_demand_owner(uuid)', 'execute');

-- 6. FK circular + índices
select 'fk circular OK' from pg_constraint where conname = 'trainer_gaps_gap_contribution_fk';
select 'indices OK' where (select count(*) from pg_indexes where indexname in
  ('gap_contributions_org_idx','gap_contributions_embedding_hnsw','trainer_gaps_status_idx','trainer_gaps_demand_idx')) = 4;

-- 7. Isolamento por org (gapContributionIsolationByOrg) — rodar em transação com ROLLBACK.
-- begin;
--   -- seed: 2 orgs, 2 profiles (1 adv por org), 2 demands, 2 trainer_gaps, 2 contribuições
--   set local role authenticated;
--   select set_config('request.jwt.claims', '{"sub":"<adv_A_uuid>"}', true);
--   select count(*) from public.gap_contributions;  -- esperado 1
--   select set_config('request.jwt.claims', '{"sub":"<adv_B_uuid>"}', true);
--   select count(*) from public.gap_contributions;  -- esperado 1
-- rollback;
