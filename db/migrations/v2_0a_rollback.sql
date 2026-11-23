-- ROLLBACK da v2_0a. Rodar DEPOIS do rollback da v2_0b.
-- O Postgres não tem DROP VALUE em enum: recria o tipo sem os 5 valores novos e troca a coluna.
-- Só demands.status usa o enum (default 'received', 2 índices btree que são reconstruídos sozinhos).
BEGIN;

-- Guarda: nenhuma demanda pode estar num status novo (rode o rollback da v2_0b antes).
DO $$
begin
  if exists (select 1 from public.demands where status::text in
     ('in_ai_production','in_supervision','in_lawyer_review','adjustments_requested','signature_checkpoint')) then
    raise exception 'Rollback abortado: ainda há demandas em status novos. Rode v2_0b_rollback.sql primeiro.';
  end if;
end $$;

ALTER TABLE public.demands ALTER COLUMN status DROP DEFAULT;
ALTER TYPE public.demand_status RENAME TO demand_status_v2;

CREATE TYPE public.demand_status AS ENUM (
  'received','in_triage','awaiting_complement','in_production','in_internal_review',
  'delivered','revision_requested','finalized','archived','deletion_requested'
);

ALTER TABLE public.demands
  ALTER COLUMN status TYPE public.demand_status USING status::text::public.demand_status;
ALTER TABLE public.demands ALTER COLUMN status SET DEFAULT 'received'::public.demand_status;

DROP TYPE public.demand_status_v2;

COMMIT;
