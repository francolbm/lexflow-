-- v2_8a_landing_visits_counter.sql
-- Contador simples de pageviews da landing pennajus.com.
-- Uma linha única (id = 1), incrementada só via RPC SECURITY DEFINER.
-- Seed inicial: 500 (número discreto para não começar em zero; decisão Franco 25/12/2026).

begin;

create table public.landing_visits_counter (
  id int primary key check (id = 1),
  count bigint not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.landing_visits_counter (id, count) values (1, 500);

-- Linha única é imutável via PostgREST: RLS ligada + policy só de SELECT.
-- Escrita acontece apenas pela RPC SECURITY DEFINER abaixo.
alter table public.landing_visits_counter enable row level security;

create policy "landing_visits_counter_public_read"
  on public.landing_visits_counter
  for select
  to anon, authenticated
  using (true);

-- RPC de incremento atômico. Retorna o novo valor após o UPDATE.
create or replace function public.increment_landing_visit()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  new_count bigint;
begin
  update public.landing_visits_counter
     set count = count + 1,
         updated_at = now()
   where id = 1
   returning count into new_count;
  return new_count;
end;
$$;

-- Revoke explícito (anon tem default grant via Supabase — ver memória supabase-revoke-anon-explicito).
revoke all on function public.increment_landing_visit() from public, anon, authenticated;

-- Grant só pra anon (landing é pública) e authenticated (quem está logado também pode bater na landing).
grant execute on function public.increment_landing_visit() to anon, authenticated;

commit;
