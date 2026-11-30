-- ROLLBACK da v2_1b: remove as 7 policies de leitura do jurista_treinador.
BEGIN;
DROP POLICY IF EXISTS demands_select_trainer          ON public.demands;
DROP POLICY IF EXISTS deliveries_select_trainer       ON public.deliveries;
DROP POLICY IF EXISTS delivery_files_select_trainer   ON public.delivery_files;
DROP POLICY IF EXISTS demand_files_select_trainer     ON public.demand_files;
DROP POLICY IF EXISTS status_history_select_trainer   ON public.demand_status_history;
DROP POLICY IF EXISTS comments_select_trainer         ON public.comments;
DROP POLICY IF EXISTS profiles_select_trainer         ON public.profiles;
COMMIT;
