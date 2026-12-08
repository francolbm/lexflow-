BEGIN;
ALTER TABLE public.organizations DROP COLUMN IF EXISTS nome_fantasia_pdf;
ALTER TABLE public.organizations DROP COLUMN IF EXISTS cor_primaria;
COMMIT;
