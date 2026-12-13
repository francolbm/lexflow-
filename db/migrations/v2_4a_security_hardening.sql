-- v2_4a_security_hardening.sql
-- Hardening apontado pelo Supabase Security Advisor (13/12/2026).
-- Ações cirúrgicas, sem mudar comportamento da app:
--   (1) Revoga EXECUTE de anon+authenticated em funções SECURITY DEFINER
--       que SÓ rodam como trigger (nunca via RPC REST).
--   (2) Revoga EXECUTE de anon nos helpers de RLS (authenticated mantém,
--       porque policies RLS avaliam no role do caller).
--   (3) Fixa search_path em 7 funções apontadas como "mutable" pelo advisor.
--   (4) Cria policy restritiva em stripe_events (hoje tem RLS enabled
--       mas zero policy — acesso só via service_role, mas a config fica
--       explícita e some do advisor).
--
-- Fora deste escopo (ficam pra v2_4b e ajustes manuais):
--   - Mover extensão `unaccent` para schema `extensions` (requer recriar
--     a função `immutable_unaccent` apontando pro novo schema).
--   - Habilitar "Leaked Password Protection" (toggle no Auth Dashboard).
--
-- RPCs preservadas (continuam executáveis por `authenticated`):
--   - org_has_active_subscription(uuid)  -- usada em app/(advogado)/demandas/nova/page.tsx
--   - org_demand_usage(uuid)             -- usada em lib/quota.ts

begin;

-- ============================================================
-- (1) Tier A — funções SECURITY DEFINER só de trigger/bootstrap
--     REVOKE anon + authenticated
-- ============================================================

revoke execute on function public.bootstrap_owner_membership()        from anon, authenticated;
revoke execute on function public.handle_new_user()                   from anon, authenticated;
revoke execute on function public.enforce_demand_status_roles()       from anon, authenticated;
revoke execute on function public.consume_demand_quota()              from anon, authenticated;
revoke execute on function public.ensure_org_has_lawyer()             from anon, authenticated;
revoke execute on function public.validate_responsible_lawyer()       from anon, authenticated;
revoke execute on function public.validate_signature_insert()         from anon, authenticated;
revoke execute on function public.rls_auto_enable()                   from anon, authenticated;

-- ============================================================
-- (2) Tier B — helpers de RLS: REVOKE só de anon
--     (authenticated precisa continuar executando pra policies avaliarem)
-- ============================================================

revoke execute on function public.is_org_member(uuid)                      from anon;
revoke execute on function public.has_org_role(uuid, public.app_role[])    from anon;
revoke execute on function public.has_org_reviewer(uuid)                   from anon;
revoke execute on function public.is_legal_trainer()                       from anon;
revoke execute on function public.can_read_delivery(uuid)                  from anon;
revoke execute on function public.can_read_demand(uuid)                    from anon;
revoke execute on function public.can_view_profile(uuid)                   from anon;
revoke execute on function public.can_write_demand_content(uuid)           from anon;

-- ============================================================
-- (3) search_path fixo nas 7 funções apontadas pelo advisor
-- ============================================================

alter function public.set_updated_at()            set search_path = public, pg_temp;
alter function public.clients_set_updated_at()    set search_path = public, pg_temp;
alter function public.signature_immutable()       set search_path = public, pg_temp;
alter function public.path_org_id(text)           set search_path = public, pg_temp;
alter function public.path_demand_id(text)        set search_path = public, pg_temp;
alter function public.path_delivery_id(text)      set search_path = public, pg_temp;
alter function public.immutable_unaccent(text)    set search_path = public, pg_temp;

-- ============================================================
-- (4) stripe_events — policy restritiva (service_role only)
--     Hoje a tabela tem RLS enabled e zero policy, então ninguém lê/escreve
--     via PostgREST (só service_role, que bypassa RLS). Explicitar a policy
--     (a) silencia o advisor e (b) deixa a intenção documentada no schema.
-- ============================================================

drop policy if exists stripe_events_service_role_only on public.stripe_events;
create policy stripe_events_service_role_only
  on public.stripe_events
  as restrictive
  for all
  to public
  using (false)
  with check (false);

commit;
