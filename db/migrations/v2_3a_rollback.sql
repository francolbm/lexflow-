-- Rollback da v2_3a_clients. Perde TODOS os clientes cadastrados.
BEGIN;

DROP TRIGGER IF EXISTS trg_clients_updated_at ON public.clients;
DROP FUNCTION IF EXISTS public.clients_set_updated_at();

DROP POLICY IF EXISTS clients_select_org    ON public.clients;
DROP POLICY IF EXISTS clients_select_staff  ON public.clients;
DROP POLICY IF EXISTS clients_insert_org    ON public.clients;
DROP POLICY IF EXISTS clients_update_org    ON public.clients;

DROP TABLE IF EXISTS public.clients;

DROP TYPE IF EXISTS public.cliente_status;
DROP TYPE IF EXISTS public.tipo_pessoa;

COMMIT;
