-- v2_6a_rollback.sql
-- Desfaz v2_6a_jardim_pgvector.sql: remove a RPC match_knowledge_chunks e a
-- tabela knowledge_chunks (com índices/policies via cascade).
--
-- Intencional: NÃO remove a extensão vector nem o schema extensions. Outras
-- features futuras podem depender deles. ATENÇÃO: apaga todos os chunks
-- vetorizados; re-ingestão é necessária após reaplicar.

begin;

drop function if exists public.match_knowledge_chunks(vector, int, text[]);

drop table if exists public.knowledge_chunks cascade;

commit;
