-- v2_4b_unaccent_schema.sql
-- Move a extensão `unaccent` do schema public para `extensions` (convenção
-- Supabase, zera o último finding `extension_in_public`).
--
-- `public.immutable_unaccent(text)` referencia `public.unaccent(...)` e é
-- usada pela coluna generated `clients.nome_normalized`. Para não quebrar
-- a coluna, tudo roda numa transação:
--   1. Garante schema `extensions`
--   2. ALTER EXTENSION unaccent SET SCHEMA extensions
--   3. CREATE OR REPLACE da função apontando para o novo schema
--      (mesma assinatura, mesmo output → coluna generated continua válida)
--   4. GRANT USAGE em extensions para os roles usuais

begin;

create schema if not exists extensions;
grant usage on schema extensions to postgres, anon, authenticated, service_role;

alter extension unaccent set schema extensions;

create or replace function public.immutable_unaccent(text)
returns text
language sql
immutable parallel safe strict
set search_path = public, pg_temp
as $function$
  select extensions.unaccent('extensions.unaccent'::regdictionary, $1)
$function$;

commit;
