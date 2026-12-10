-- Rollback de v2_3f_clients_motivo_inativacao.sql
BEGIN;
ALTER TABLE public.clients
  DROP COLUMN IF EXISTS motivo_inativacao_tipo,
  DROP COLUMN IF EXISTS motivo_inativacao_texto,
  DROP COLUMN IF EXISTS inativado_em,
  DROP COLUMN IF EXISTS inativado_por;
DROP TYPE IF EXISTS public.motivo_inativacao_tipo;
COMMIT;
