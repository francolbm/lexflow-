-- PennaJus v2.3 — migration F: motivo + autor + data da inativação do cliente.
-- Regra de negócio: ao inativar, advogado escolhe motivo (dropdown de 7 opções) e
-- preenche texto livre de 1-20 caracteres. Bloqueio de inativação com demanda aberta
-- (status != finalized/canceled) fica no handler da aplicação, não no banco.
-- Campos ficam preenchidos quando status='inativo'; null em qualquer outro status.
-- Reativação (status->ativo) preserva motivo pra timeline futura (não limpa).

BEGIN;

-- Enum dos 7 motivos aprovados em 10/12/2026 (Franco).
DO $$ BEGIN
  CREATE TYPE public.motivo_inativacao_tipo AS ENUM (
    'cliente_faleceu',
    'mudou_de_advogado',
    'caso_encerrado',
    'sem_contato',
    'inadimplencia',
    'cadastro_duplicado',
    'outro'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS motivo_inativacao_tipo  public.motivo_inativacao_tipo,
  ADD COLUMN IF NOT EXISTS motivo_inativacao_texto text
    CHECK (motivo_inativacao_texto IS NULL OR char_length(btrim(motivo_inativacao_texto)) BETWEEN 1 AND 20),
  ADD COLUMN IF NOT EXISTS inativado_em            timestamptz,
  ADD COLUMN IF NOT EXISTS inativado_por           uuid REFERENCES auth.users(id);

COMMIT;
