-- PennaJus v2.3 — migration B: adiciona demands.cliente_id NULLABLE.
-- Fase 1 de 2: aplicação já exige preenchimento no endpoint.
-- Fase 2 (v2_3c) troca pra NOT NULL, aplicada DEPOIS do Franco preencher
-- as demandas legadas via Migration_Plan_v2 (passo manual).
-- Nome do campo: 'cliente_id' (pt-BR) pra NÃO colidir com demands.client_user_id
-- existente (que referencia auth.users — é o usuário-parte, não o cliente-carteira).

BEGIN;

ALTER TABLE public.demands
  ADD COLUMN IF NOT EXISTS cliente_id uuid REFERENCES public.clients(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_demands_cliente ON public.demands(cliente_id);

COMMIT;
