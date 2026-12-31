-- Rollback da v2_9e: remove profiles.oab_verified.
-- Antes de rodar: reverter o código que lê a coluna (app/api/perfil/oab, Perfil e lib/office.ts).
begin;
drop trigger if exists trg_block_oab_verified_change on public.profiles;
drop function if exists public.block_oab_verified_change();
alter table public.profiles drop column if exists oab_verified;
commit;
