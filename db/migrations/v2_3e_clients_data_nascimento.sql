-- PennaJus v2.3 — migration E: data de nascimento para PF (certidão Receita Federal).
-- Nullable: só obrigatório preencher pra PF quando o escritório precisar gerar CND individual.
-- CHECK garante range razoável sem depender de CURRENT_DATE (que não é IMMUTABLE).
-- PJ não deve preencher: aplicação zera o campo no normalize quando tipo_pessoa='PJ'.

BEGIN;

ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS data_nascimento date
    CHECK (data_nascimento IS NULL OR data_nascimento >= '1900-01-01');

COMMIT;
