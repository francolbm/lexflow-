-- PennaJus v2.3 — migration D: identidade visual customizável por organização.
-- cor_primaria: hex #RRGGBB (nullable = usa navy PennaJus #0a192f como fallback no PDF).
-- nome_fantasia_pdf: texto curto (nullable = usa organizations.name no cabeçalho do PDF).
-- Logo: já existe em organizations.logo_url (bucket 'logos', upload via /api/escritorio/logo).

BEGIN;

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS cor_primaria text
    CHECK (cor_primaria IS NULL OR cor_primaria ~ '^#[0-9A-Fa-f]{6}$');

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS nome_fantasia_pdf text
    CHECK (nome_fantasia_pdf IS NULL OR char_length(btrim(nome_fantasia_pdf)) BETWEEN 1 AND 80);

COMMIT;
