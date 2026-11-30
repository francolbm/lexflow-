-- ROLLBACK da v2_1a: remove infra do jurista_treinador.
-- NÃO deleta arquivos do bucket automaticamente — Franco decide se mantém os uploads.

BEGIN;

-- Guarda: se Gabriel ou qualquer usuário ainda tem role jurista_treinador, aborta.
DO $$
begin
  if exists (select 1 from public.profiles where role = 'jurista_treinador') then
    raise exception 'Rollback abortado: ainda há usuários com role jurista_treinador. Remova-os antes.';
  end if;
end $$;

-- Policies storage
DROP POLICY IF EXISTS training_models_storage_select ON storage.objects;
DROP POLICY IF EXISTS training_models_storage_insert ON storage.objects;

-- Tabelas
DROP POLICY IF EXISTS training_feedback_select_staff    ON public.training_feedback;
DROP POLICY IF EXISTS training_feedback_insert_trainer  ON public.training_feedback;
DROP POLICY IF EXISTS training_models_select_staff      ON public.training_models;
DROP POLICY IF EXISTS training_models_insert_trainer    ON public.training_models;

DROP TABLE IF EXISTS public.training_feedback;
DROP TABLE IF EXISTS public.training_models;

-- Função
DROP FUNCTION IF EXISTS public.is_legal_trainer();

-- CHECK: volta ao estado anterior (4 valores).
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
-- NÃO recria o CHECK antigo — não sabemos se existia originalmente. Franco restaura manualmente se precisar.

-- Bucket: só remove se vazio (segurança).
DO $$
begin
  if not exists (select 1 from storage.objects where bucket_id = 'training-models') then
    delete from storage.buckets where id = 'training-models';
  else
    raise notice 'Bucket training-models mantido: ainda contém arquivos.';
  end if;
end $$;

COMMIT;
