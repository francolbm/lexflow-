-- Rollback de v2_3e_clients_data_nascimento.sql
BEGIN;
ALTER TABLE public.clients DROP COLUMN IF EXISTS data_nascimento;
COMMIT;
