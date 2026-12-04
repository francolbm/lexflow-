-- v2_2a_performance_hints.sql
-- Ajustes de performance apontados pelo Supabase Performance Advisor (02/12/2026):
--   (1) Índices em FKs de organization_id — filtro usado em quase todo WHERE multi-tenant.
--   (2) Reescrever 15 políticas RLS trocando auth.<fn>() por (select auth.<fn>()),
--       para que o Postgres avalie a função 1x e não por linha (InitPlan).
-- Comportamento das políticas é EQUIVALENTE — só muda o plano de execução.

begin;

-- ============================================================
-- (1) Índices em foreign keys de organization_id
-- ============================================================

create index if not exists audit_logs_organization_id_idx
  on public.audit_logs (organization_id);

create index if not exists comments_organization_id_idx
  on public.comments (organization_id);

create index if not exists deliveries_organization_id_idx
  on public.deliveries (organization_id);

create index if not exists delivery_files_organization_id_idx
  on public.delivery_files (organization_id);

create index if not exists demand_files_organization_id_idx
  on public.demand_files (organization_id);

create index if not exists demand_status_history_organization_id_idx
  on public.demand_status_history (organization_id);

create index if not exists notifications_organization_id_idx
  on public.notifications (organization_id);

-- ============================================================
-- (2) RLS: auth.<fn>() -> (select auth.<fn>())
-- ============================================================

-- audit_logs
drop policy if exists audit_logs_insert on public.audit_logs;
create policy audit_logs_insert on public.audit_logs
  for insert to authenticated
  with check (
    (user_id = (select auth.uid()))
    and (organization_id in (
      select organization_members.organization_id
      from organization_members
      where organization_members.user_id = (select auth.uid())
    ))
  );

drop policy if exists audit_logs_select_org on public.audit_logs;
create policy audit_logs_select_org on public.audit_logs
  for select
  using (
    organization_id in (
      select organization_members.organization_id
      from organization_members
      where organization_members.user_id = (select auth.uid())
    )
  );

-- comments
drop policy if exists comments_insert on public.comments;
create policy comments_insert on public.comments
  for insert to authenticated
  with check (
    (author_user_id = (select auth.uid()))
    and exists (
      select 1 from demands d
      where d.id = comments.demand_id
        and d.organization_id = d.organization_id
        and (
          has_org_role(d.organization_id, array['admin'::app_role, 'lawyer'::app_role])
          or (d.client_user_id = (select auth.uid()) and comments.internal_only = false)
        )
    )
  );

drop policy if exists comments_select on public.comments;
create policy comments_select on public.comments
  for select to authenticated
  using (
    has_org_role(organization_id, array['admin'::app_role, 'lawyer'::app_role])
    or (
      internal_only = false
      and exists (
        select 1 from demands d
        where d.id = comments.demand_id
          and d.client_user_id = (select auth.uid())
      )
    )
  );

drop policy if exists comments_update_admin_lawyer_or_author on public.comments;
create policy comments_update_admin_lawyer_or_author on public.comments
  for update to authenticated
  using (
    (author_user_id = (select auth.uid()))
    or has_org_role(organization_id, array['admin'::app_role, 'lawyer'::app_role])
  )
  with check (
    (author_user_id = (select auth.uid()))
    or has_org_role(organization_id, array['admin'::app_role, 'lawyer'::app_role])
  );

-- demand_status_history
drop policy if exists status_history_org on public.demand_status_history;
create policy status_history_org on public.demand_status_history
  for select
  using (
    organization_id in (
      select organization_members.organization_id
      from organization_members
      where organization_members.user_id = (select auth.uid())
    )
  );

-- demands
drop policy if exists demands_insert_member_or_client on public.demands;
create policy demands_insert_member_or_client on public.demands
  for insert to authenticated
  with check (
    org_has_active_subscription(organization_id)
    and (
      (
        has_org_role(organization_id, array['admin'::app_role, 'lawyer'::app_role, 'assistant'::app_role])
        and created_by = (select auth.uid())
      )
      or (
        has_org_role(organization_id, array['client'::app_role])
        and created_by = (select auth.uid())
        and client_user_id = (select auth.uid())
      )
    )
  );

drop policy if exists demands_select_by_role on public.demands;
create policy demands_select_by_role on public.demands
  for select to authenticated
  using (
    has_org_role(organization_id, array['admin'::app_role, 'lawyer'::app_role, 'assistant'::app_role])
    or client_user_id = (select auth.uid())
  );

-- notifications
drop policy if exists notifications_own on public.notifications;
create policy notifications_own on public.notifications
  for all
  using (user_id = (select auth.uid()));

-- organization_areas
drop policy if exists org_areas_select on public.organization_areas;
create policy org_areas_select on public.organization_areas
  for select
  using (
    exists (
      select 1 from organization_members m
      where m.organization_id = organization_areas.organization_id
        and m.user_id = (select auth.uid())
        and m.status = 'active'::membership_status
    )
  );

-- organization_members
drop policy if exists members_select_self_or_admin on public.organization_members;
create policy members_select_self_or_admin on public.organization_members
  for select to authenticated
  using (
    (user_id = (select auth.uid()))
    or has_org_role(organization_id, array['admin'::app_role])
  );

-- process_readings
drop policy if exists process_readings_select_org on public.process_readings;
create policy process_readings_select_org on public.process_readings
  for select to authenticated
  using (
    organization_id in (
      select om.organization_id
      from organization_members om
      where om.user_id = (select auth.uid())
    )
  );

-- profiles
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- training_feedback
drop policy if exists training_feedback_insert_trainer on public.training_feedback;
create policy training_feedback_insert_trainer on public.training_feedback
  for insert
  with check (
    is_legal_trainer() and trainer_id = (select auth.uid())
  );

-- training_models
drop policy if exists training_models_insert_trainer on public.training_models;
create policy training_models_insert_trainer on public.training_models
  for insert
  with check (
    is_legal_trainer() and uploaded_by = (select auth.uid())
  );

commit;
