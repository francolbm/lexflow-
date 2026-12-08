BEGIN;
DROP INDEX IF EXISTS public.idx_demands_cliente;
ALTER TABLE public.demands DROP COLUMN IF EXISTS cliente_id;
COMMIT;
