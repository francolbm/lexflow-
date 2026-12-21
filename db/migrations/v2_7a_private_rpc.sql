-- v2_7a (parte 2) — Canal de Lacunas Fase 1-A: RPC da Via Privada.
-- Busca semântica em gap_contributions filtrada por organization_id.
-- SECURITY DEFINER ignora RLS; o filtro target_org é a garantia de isolamento,
-- por isso o EXECUTE fica restrito a service_role (nunca authenticated/anon).
begin;

create or replace function public.match_gap_contributions(
  query_embedding extensions.vector(1024),
  target_org uuid,
  match_count int
)
returns table (id uuid, input_text text, legal_area text, artigo_lei text, score float)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select gc.id, gc.input_text, gc.legal_area, gc.artigo_lei,
         (1 - (gc.embedding <=> query_embedding))::float as score
  from public.gap_contributions gc
  where gc.organization_id = target_org
    and gc.embedding is not null
  order by gc.embedding <=> query_embedding
  limit match_count;
$$;

revoke all on function public.match_gap_contributions(extensions.vector, uuid, int) from public, anon, authenticated;
grant execute on function public.match_gap_contributions(extensions.vector, uuid, int) to service_role;

commit;
