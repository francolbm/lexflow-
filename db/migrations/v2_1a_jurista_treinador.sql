-- PennaJus v2.1 — migration A: role jurista_treinador + infra de treinamento.
-- Dr. Gabriel Camata entra como staff PennaJus com visão global e permissões RESTRITAS:
-- lê demandas/deliveries como staff, mas só escreve em training_feedback e training_models.
-- Rodar DEPOIS das migrations v2_0a/v2_0b/v2_0c.

BEGIN;

-- ───────────────────────────── 1. Role 'jurista_treinador' em profiles ─────────────────────────────
-- profiles.role é texto (ver lib/types.ts UserRole). Se existir CHECK, recria incluindo o novo valor.
DO $$
DECLARE
  cons_name text;
BEGIN
  SELECT conname INTO cons_name FROM pg_constraint
   WHERE conrelid = 'public.profiles'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) ILIKE '%role%';
  IF cons_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', cons_name);
  END IF;
END $$;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('advogado','assistente','operador','admin','jurista_treinador'));

-- ───────────────────────────── 2. Função is_legal_trainer() ─────────────────────────────
CREATE OR REPLACE FUNCTION public.is_legal_trainer()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
     WHERE id = auth.uid() AND role = 'jurista_treinador'
  );
$$;

-- ───────────────────────────── 3. Tabela training_feedback ─────────────────────────────
-- Append-only: Gabriel comenta uma versão específica (delivery_id) de uma demanda.
CREATE TABLE IF NOT EXISTS public.training_feedback (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  demand_id      uuid NOT NULL REFERENCES public.demands(id) ON DELETE CASCADE,
  delivery_id    uuid NOT NULL REFERENCES public.deliveries(id) ON DELETE CASCADE,
  trainer_id     uuid NOT NULL REFERENCES auth.users(id),
  verdict        text NOT NULL CHECK (verdict IN ('approved','rejected','needs_adjustment')),
  feedback_text  text NOT NULL CHECK (btrim(feedback_text) <> ''),
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS training_feedback_demand_idx   ON public.training_feedback(demand_id);
CREATE INDEX IF NOT EXISTS training_feedback_delivery_idx ON public.training_feedback(delivery_id);
CREATE INDEX IF NOT EXISTS training_feedback_trainer_idx  ON public.training_feedback(trainer_id);

ALTER TABLE public.training_feedback ENABLE ROW LEVEL SECURITY;

-- Leitura: staff PennaJus (operador/admin/trainer).
CREATE POLICY training_feedback_select_staff ON public.training_feedback FOR SELECT
  USING (public.is_platform_staff() OR public.is_legal_trainer());

-- Escrita: só trainer, e só com trainer_id = auth.uid().
CREATE POLICY training_feedback_insert_trainer ON public.training_feedback FOR INSERT
  WITH CHECK (public.is_legal_trainer() AND trainer_id = auth.uid());

-- SEM policies de UPDATE e DELETE: feedback é append-only.

-- ───────────────────────────── 4. Tabela training_models ─────────────────────────────
CREATE TABLE IF NOT EXISTS public.training_models (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  uploaded_by           uuid NOT NULL REFERENCES auth.users(id),
  area_of_law           public.legal_area NOT NULL,
  storage_path          text NOT NULL UNIQUE,
  original_filename     text NOT NULL,
  file_size             integer NOT NULL CHECK (file_size > 0 AND file_size <= 10485760),
  mime_type             text NOT NULL CHECK (mime_type IN (
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  )),
  authorship_confirmed  boolean NOT NULL DEFAULT true,
  notes                 text,
  created_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS training_models_area_idx     ON public.training_models(area_of_law);
CREATE INDEX IF NOT EXISTS training_models_uploader_idx ON public.training_models(uploaded_by);

ALTER TABLE public.training_models ENABLE ROW LEVEL SECURITY;

CREATE POLICY training_models_select_staff ON public.training_models FOR SELECT
  USING (public.is_platform_staff() OR public.is_legal_trainer());

CREATE POLICY training_models_insert_trainer ON public.training_models FOR INSERT
  WITH CHECK (public.is_legal_trainer() AND uploaded_by = auth.uid());

-- ───────────────────────────── 5. Bucket privado training-models ─────────────────────────────
INSERT INTO storage.buckets (id, name, public)
  VALUES ('training-models', 'training-models', false)
  ON CONFLICT (id) DO NOTHING;

-- Upload: só trainer. Leitura via storage: staff + trainer.
-- (Downloads reais na UI usam service client; essas policies são o cerco quando o client JS acessa direto.)
CREATE POLICY training_models_storage_select ON storage.objects FOR SELECT
  USING (bucket_id = 'training-models' AND (public.is_platform_staff() OR public.is_legal_trainer()));

CREATE POLICY training_models_storage_insert ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'training-models' AND public.is_legal_trainer());

COMMIT;
