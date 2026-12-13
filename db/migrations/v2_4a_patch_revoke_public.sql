-- v2_4a_patch_revoke_public.sql
-- Patch da v2_4a: os REVOKEs de anon/authenticated foram no-op porque o
-- grant real estava em PUBLIC (default do Postgres: `GRANT EXECUTE ... TO
-- PUBLIC` ao criar funções sem restrição). Anon e authenticated herdam
-- EXECUTE via PUBLIC, então só REVOKE FROM PUBLIC tira o acesso.
--
-- Para o Tier B (helpers de RLS), REVOKE FROM PUBLIC + GRANT explícito
-- pra authenticated preserva o que a RLS precisa.

begin;

-- ============================================================
-- Tier A — remove PUBLIC inteiro (nenhum caller via REST)
-- ============================================================

revoke execute on function public.bootstrap_owner_membership()        from public;
revoke execute on function public.handle_new_user()                   from public;
revoke execute on function public.enforce_demand_status_roles()       from public;
revoke execute on function public.consume_demand_quota()              from public;
revoke execute on function public.ensure_org_has_lawyer()             from public;
revoke execute on function public.validate_responsible_lawyer()       from public;
revoke execute on function public.validate_signature_insert()         from public;
revoke execute on function public.rls_auto_enable()                   from public;

-- ============================================================
-- Tier B — remove PUBLIC e re-concede só pra authenticated
-- ============================================================

revoke execute on function public.is_org_member(uuid)                      from public;
grant  execute on function public.is_org_member(uuid)                      to authenticated;

revoke execute on function public.has_org_role(uuid, public.app_role[])    from public;
grant  execute on function public.has_org_role(uuid, public.app_role[])    to authenticated;

revoke execute on function public.has_org_reviewer(uuid)                   from public;
grant  execute on function public.has_org_reviewer(uuid)                   to authenticated;

revoke execute on function public.is_legal_trainer()                       from public;
grant  execute on function public.is_legal_trainer()                       to authenticated;

revoke execute on function public.can_read_delivery(uuid)                  from public;
grant  execute on function public.can_read_delivery(uuid)                  to authenticated;

revoke execute on function public.can_read_demand(uuid)                    from public;
grant  execute on function public.can_read_demand(uuid)                    to authenticated;

revoke execute on function public.can_view_profile(uuid)                   from public;
grant  execute on function public.can_view_profile(uuid)                   to authenticated;

revoke execute on function public.can_write_demand_content(uuid)           from public;
grant  execute on function public.can_write_demand_content(uuid)           to authenticated;

-- ============================================================
-- Tier C — as RPCs legítimas: remove PUBLIC e mantém authenticated
-- (o advisor flagga "authenticated_security_definer" mesmo pra essas,
--  mas elas são chamadas intencionalmente pela app. Fica como "aceito")
-- ============================================================

revoke execute on function public.org_has_active_subscription(uuid)   from public;
grant  execute on function public.org_has_active_subscription(uuid)   to authenticated;

revoke execute on function public.org_demand_usage(uuid)              from public;
grant  execute on function public.org_demand_usage(uuid)              to authenticated;

-- Extras que o advisor flaggou mas não entraram no plano original
-- (também herdam via PUBLIC):
revoke execute on function public.is_platform_staff()                 from public;
grant  execute on function public.is_platform_staff()                 to authenticated;

revoke execute on function public.shares_org_with(uuid)               from public;
grant  execute on function public.shares_org_with(uuid)               to authenticated;

commit;
