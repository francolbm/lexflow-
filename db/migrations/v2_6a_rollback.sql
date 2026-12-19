-- v2_6a_rollback.sql
-- Desfaz v2_6a_jardim_pgvector.sql: remove a RPC match_knowledge_chunks,
-- a tabela knowledge_chunks (e seus índices/policies via cascade) e a extensão vector.
-- ATENÇÃO: apaga todos os chunks vetorizados. Re-ingestão é necessária após reaplicar.

begin;

drop function if exists public.match_knowledge_chunks(vector, int, text[]);

drop table if exists public.knowledge_chunks cascade;

drop extension if exists vector;

commit;
