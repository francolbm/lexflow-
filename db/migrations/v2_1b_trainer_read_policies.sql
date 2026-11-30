-- PennaJus v2.1 — migration B: policies de LEITURA pra jurista_treinador nas 7 tabelas
-- que /admin/* lê (demands, deliveries, delivery_files, demand_files, demand_status_history,
-- comments, profiles). Espelha as policies *_select_staff existentes, trocando is_platform_staff()
-- por is_legal_trainer(). Só leitura — escrita permanece bloqueada.
-- Rodar DEPOIS da v2_1a.

BEGIN;

CREATE POLICY demands_select_trainer ON public.demands FOR SELECT
  USING (public.is_legal_trainer());

CREATE POLICY deliveries_select_trainer ON public.deliveries FOR SELECT
  USING (public.is_legal_trainer());

-- delivery_files não tem *_select_staff — a função can_read_delivery já cobria staff via org.
-- Trainer é global, então ganha policy própria.
CREATE POLICY delivery_files_select_trainer ON public.delivery_files FOR SELECT
  USING (public.is_legal_trainer());

CREATE POLICY demand_files_select_trainer ON public.demand_files FOR SELECT
  USING (public.is_legal_trainer());

CREATE POLICY status_history_select_trainer ON public.demand_status_history FOR SELECT
  USING (public.is_legal_trainer());

CREATE POLICY comments_select_trainer ON public.comments FOR SELECT
  USING (public.is_legal_trainer());

CREATE POLICY profiles_select_trainer ON public.profiles FOR SELECT
  USING (public.is_legal_trainer());

COMMIT;
