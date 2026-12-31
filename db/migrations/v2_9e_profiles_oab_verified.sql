-- v2_9e — profiles.oab_verified (OAB conferida pela equipe PennaJus)
-- Autorização necessária: "autorizo migration v2_9e"
--
-- Contexto:
-- O bloqueio de demandas sem OAB (POST /api/demandas, encaminhar, assinar) libera
-- a edição de número e UF da OAB no Perfil (POST /api/perfil/oab). Depois que a
-- equipe confere a OAB no CNA, ela fica travada: oab_verified = true.
-- lib/office.ts (Perfil > Escritório) já lê esta coluna.
-- Ninguém do navegador marca a própria OAB como verificada: só a chave de serviço.

begin;

alter table public.profiles
  add column if not exists oab_verified boolean not null default false;

comment on column public.profiles.oab_verified is
  'OAB conferida pela equipe PennaJus. true = número e UF não mudam pelo Perfil (só pelo suporte).';

-- Leitura pelo próprio usuário (inofensivo se o SELECT já for da tabela inteira);
-- escrita nunca pelo navegador.
grant select (oab_verified) on public.profiles to authenticated;
revoke update (oab_verified) on public.profiles from anon, authenticated;

-- Defesa em profundidade: o REVOKE UPDATE em coluna acima não impede escrita quando
-- a role (authenticated) já tem GRANT UPDATE na tabela inteira — que é o padrão do
-- Supabase. Este trigger garante que nenhum caller autenticado consiga mudar
-- oab_verified direto pelo supabase-js, bypassando POST /api/perfil/oab.
--
-- auth.role() lê o claim `role` do JWT da requisição:
--   'authenticated' → chamada do navegador via supabase-js → bloqueado.
--   'service_role'  → chamada dos endpoints de suporte (createServiceClient) → passa.
--   NULL/outro      → superusuário do SQL Editor, trigger administrativo → passa.
-- Não usar SECURITY DEFINER aqui: trigger já roda com permissões do owner da tabela
-- e precisamos ler o claim do caller real, não substituir pelo owner da função.
create or replace function public.block_oab_verified_change()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if old.oab_verified is distinct from new.oab_verified
     and auth.role() = 'authenticated' then
    raise exception 'oab_verified só pode ser alterada pelo suporte PennaJus'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_block_oab_verified_change on public.profiles;
create trigger trg_block_oab_verified_change
  before update of oab_verified on public.profiles
  for each row execute function public.block_oab_verified_change();

commit;
