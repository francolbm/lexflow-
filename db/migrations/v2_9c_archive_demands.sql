-- v2_9c — Arquivamento de demandas após aprovação da exclusão pelo admin
-- Autorização necessária: "autorizo migration v2_9c"
--
-- Contexto:
-- Quando o advogado solicita exclusão de uma demanda, ela vira status
-- 'deletion_requested' com o motivo em comentário interno. Hoje não há onde
-- gerenciar essas solicitações. Esta migration adiciona o conceito de
-- "arquivada": o admin aprova e arquiva (soft-delete); a demanda some do
-- painel do advogado mas fica no banco pra auditoria. Exclusão física
-- acontece só após 5 anos (regra de negócio, fora desta migration).

begin;

-- 1. Colunas de arquivamento
alter table public.demands
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references auth.users(id) on delete set null,
  add column if not exists archive_note text;

comment on column public.demands.archived_at is 'Momento em que o admin aprovou a exclusão e arquivou a demanda. NULL = ativa.';
comment on column public.demands.archived_by is 'Admin que aprovou o arquivamento.';
comment on column public.demands.archive_note is 'Observação interna opcional do admin ao arquivar.';

-- 2. Índice parcial pra consultas rápidas de demandas ativas (99% dos casos)
create index if not exists idx_demands_org_active
  on public.demands (organization_id, created_at desc)
  where archived_at is null;

-- 3. Índice pra listar arquivadas recentes no painel admin
create index if not exists idx_demands_archived_at
  on public.demands (archived_at desc)
  where archived_at is not null;

commit;
