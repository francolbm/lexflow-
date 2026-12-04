-- v2_2a_rollback.sql
-- Desfaz v2_2a_performance_hints.sql:
--   - Dropa os 7 índices criados.
--   - Restaura as 15 políticas RLS no formato antigo com auth.<fn>() literal.

begin;

-- ============================================================
-- Dropar índices criados
-- ============================================================

drop index if exists public.audit_logs_organization_id_idx;
drop index if exists public.comments_organization_id_idx;
drop index if exists public.deliveries_organization_id_idx;
drop index if exists public.delivery_files_organization_id_idx;
drop index if exists public.demand_files_organization_id_idx;
drop index if exists public.demand_status_history_organization_id_idx;
drop index if exists public.notifications_organization_id_idx;

-- ============================================================
-- Restaurar políticas no formato original (auth.<fn>() direto)
-- ============================================================

-- audit_logs
drop policy if exists audit_logs_insert on public.audit_logs;
create policy audit_logs_insert on public.audit_logs
  for insert to authenticated
  with check (
    (user_id = auth.uid())
    and (organization_id in (
      select organization_members.organization_id
      from organization_members
      where organization_members.user_id = auth.uid()
    ))
  );

drop policy if exists audit_logs_select_org on public.audit_logs;
create policy audit_logs_select_org on public.audit_logs
  for select
  using (
    organization_id in (
      select organization_members.organization_id
      from organization_members
      where organization_members.user_id = auth.uid()
    )
  );

-- comments
drop policy if exists comments_insert on public.comments;
create policy comments_insert on public.comments
  for insert to authenticated
  with check (
    (author_user_id = auth.uid())
    and exists (
      select 1 from demands d
      where d.id = comments.demand_id
        and d.organization_id = d.organization_id
        and (
          has_org_role(d.organization_id, array['admin'::app_role, 'lawyer'::app_role])
          or (d.client_user_id = auth.uid() and comments.internal_only = false)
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
          and d.client_user_id = auth.uid()
      )
    )
  );

drop policy if exists comments_update_admin_lawyer_or_author on public.comments;
create policy comments_update_admin_lawyer_or_author on public.comments
  for update to authenticated
  using (
    (author_user_id = auth.uid())
    or has_org_role(organization_id, array['admin'::app_role, 'lawyer'::app_role])
  )
  with check (
    (author_user_id = auth.uid())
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
      where organization_members.user_id = auth.uid()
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
        and created_by = auth.uid()
      )
      or (
        has_org_role(organization_id, array['client'::app_role])
        and created_by = auth.uid()
        and client_user_id = auth.uid()
      )
    )
  );

drop policy if exists demands_select_by_role on public.demands;
create policy demands_select_by_role on public.demands
  for select to authenticated
  using (
    has_org_role(organization_id, array['admin'::app_role, 'lawyer'::app_role, 'assistant'::app_role])
    or client_user_id = auth.uid()
  );

-- notifications
drop policy if exists notifications_own on public.notifications;
create policy notifications_own on public.notifications
  for all
  using (user_id = auth.uid());

-- organization_areas
drop policy if exists org_areas_select on public.organization_areas;
create policy org_areas_select on public.organization_areas
  for select
  using (
    exists (
      select 1 from organization_members m
      where m.organization_id = organization_areas.organization_id
        and m.user_id = auth.uid()
        and m.status = 'active'::membership_status
    )
  );

-- organization_members
drop policy if exists members_select_self_or_admin on public.organization_members;
create policy members_select_self_or_admin on public.organization_members
  for select to authenticated
  using (
    (user_id = auth.uid())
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
      where om.user_id = auth.uid()
    )
  );

-- profiles
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- training_feedback
drop policy if exists training_feedback_insert_trainer on public.training_feedback;
create policy training_feedback_insert_trainer on public.training_feedback
  for insert
  with check (
    is_legal_trainer() and trainer_id = auth.uid()
  );

-- training_models
drop policy if exists training_models_insert_trainer on public.training_models;
create policy training_models_insert_trainer on public.training_models
  for insert
  with check (
    is_legal_trainer() and uploaded_by = auth.uid()
  );

commit;
