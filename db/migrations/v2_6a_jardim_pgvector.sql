-- v2_6a — Jardim Murado: habilita pgvector e cria knowledge_chunks (LEGISLAÇÃO).
--
-- ATENÇÃO: esta migration é um RASCUNHO do spike Fase 0 e NÃO foi aplicada em
-- produção. Rodada apenas no stack local (supabase start, porta 54322) para
-- validar formato, latência de retrieval e qualidade do top-5.
--
-- Escopo do spike (Mínimo B, confirmado 18/12/2026):
-- - 9 corpos legais: CF/88+ADCT, LINDB, CC, CPC, CDC, ECA, LBI, Lei 8.245/91,
--   CLT completa (5.206 artigos no total).
-- - Metadata da Portaria CNJ 374/2026 §5º: urn + fonte_url + baixado_em para
--   atribuição formal em cada chunk citado pelo Produtor.
-- - Dimensão fixa 1024: Voyage-3 nativo; OpenAI-3-small via Matryoshka
--   (dimensions=1024). Permite fallback sem reindexar.
-- - HNSW com cosine distance: escolha padrão pgvector >= 0.5 para retrieval
--   semântico. m=16 e ef_construction=64 são defaults; ajustar só se latência
--   p95 exceder 200ms em 5k rows.

begin;

-- pgvector no schema extensions (mesmo padrão de v2_4b_unaccent_schema.sql;
-- evita o advisor extension_in_public). search_path da sessão e da RPC incluem
-- extensions para resolver o tipo vector e o operador <=>.
create schema if not exists extensions;
grant usage on schema extensions to postgres, anon, authenticated, service_role;
create extension if not exists vector with schema extensions;
set local search_path = public, extensions;

create table if not exists public.knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  codigo text not null,
  numero text not null,
  texto text not null,
  materia jsonb not null default '[]'::jsonb,
  revogado boolean not null default false,
  urn text not null,
  ementa_lei text,
  fonte_url text not null,
  baixado_em date not null,
  embedding vector(1024) not null,
  embedding_provider text not null,
  created_at timestamptz not null default now(),
  unique (codigo, numero)
);

create index if not exists knowledge_chunks_embedding_hnsw
  on public.knowledge_chunks
  using hnsw (embedding vector_cosine_ops);

create index if not exists knowledge_chunks_codigo_idx
  on public.knowledge_chunks (codigo)
  where revogado = false;

alter table public.knowledge_chunks enable row level security;

-- RLS: leitura pública (conteúdo é lei federal, domínio público).
-- Escrita bloqueada no cliente — só service_role (ingestão via script) altera.
drop policy if exists knowledge_chunks_read_all on public.knowledge_chunks;

create policy knowledge_chunks_read_all
  on public.knowledge_chunks
  for select
  using (true);

comment on table public.knowledge_chunks is
  'Jardim Murado Fase 0: legislação federal brasileira vetorizada. '
  'Dimensão 1024 compartilhada entre Voyage-3 (nativo) e OpenAI-3-small (Matryoshka). '
  'Fonte: github.com/ctresb/leis (licença MIT).';

-- RPC de busca semântica. Retorna os chunks mais próximos (cosine) da query,
-- opcionalmente filtrados por codigo (ex.: ARRAY['CPC']). codigos_filter NULL
-- ou vazio = sem filtro. Chunks revogados nunca são retornados.
create or replace function public.match_knowledge_chunks(
  query_embedding vector(1024),
  match_count int,
  codigos_filter text[]
)
returns table (
  id uuid,
  codigo text,
  numero text,
  texto text,
  materia jsonb,
  urn text,
  fonte_url text,
  score real
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select
    kc.id,
    kc.codigo,
    kc.numero,
    kc.texto,
    kc.materia,
    kc.urn,
    kc.fonte_url,
    (1 - (kc.embedding <=> query_embedding))::real as score
  from public.knowledge_chunks kc
  where kc.revogado = false
    and (array_length(codigos_filter, 1) is null or kc.codigo = any(codigos_filter))
  order by kc.embedding <=> query_embedding
  limit match_count;
$$;

-- Revoke explícito de anon: `revoke from public` não basta, porque anon recebe
-- EXECUTE via default privileges do schema public (lição de v2_4a/v2_5a).
revoke all on function public.match_knowledge_chunks(vector, int, text[]) from public, anon, authenticated;
grant execute on function public.match_knowledge_chunks(vector, int, text[]) to service_role, authenticated;

commit;
