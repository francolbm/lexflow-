-- v2_4a_rollback.sql
-- Desfaz v2_4a_security_hardening.sql, restaurando o estado anterior
-- (que era o default do Postgres: EXECUTE para public em todas as funções,
--  search_path mutável, stripe_events sem policy).

begin;

-- (4) Remove a policy explícita de stripe_events
drop policy if exists stripe_events_service_role_only on public.stripe_events;

-- (3) Remove search_path fixo
alter function public.set_updated_at()            reset search_path;
alter function public.clients_set_updated_at()    reset search_path;
alter function public.signature_immutable()       reset search_path;
alter function public.path_org_id(text)           reset search_path;
alter function public.path_demand_id(text)        reset search_path;
alter function public.path_delivery_id(text)      reset search_path;
alter function public.immutable_unaccent(text)    reset search_path;

-- (2) Devolve EXECUTE pra anon nos helpers de RLS
grant execute on function public.is_org_member(uuid)                      to anon;
grant execute on function public.has_org_role(uuid, public.app_role[])    to anon;
grant execute on function public.has_org_reviewer(uuid)                   to anon;
grant execute on function public.is_legal_trainer()                       to anon;
grant execute on function public.can_read_delivery(uuid)                  to anon;
grant execute on function public.can_read_demand(uuid)                    to anon;
grant execute on function public.can_view_profile(uuid)                   to anon;
grant execute on function public.can_write_demand_content(uuid)           to anon;

-- (1) Devolve EXECUTE pra anon+authenticated nas funções de trigger/bootstrap
grant execute on function public.bootstrap_owner_membership()        to anon, authenticated;
grant execute on function public.handle_new_user()                   to anon, authenticated;
grant execute on function public.enforce_demand_status_roles()       to anon, authenticated;
grant execute on function public.consume_demand_quota()              to anon, authenticated;
grant execute on function public.ensure_org_has_lawyer()             to anon, authenticated;
grant execute on function public.validate_responsible_lawyer()       to anon, authenticated;
grant execute on function public.validate_signature_insert()         to anon, authenticated;
grant execute on function public.rls_auto_enable()                   to anon, authenticated;

commit;
