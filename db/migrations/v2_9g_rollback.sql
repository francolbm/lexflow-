-- Rollback v2_9g: remove a coluna format_version da deliveries.
-- Executar apenas se precisar desfazer o deploy das Regras A+B.
-- Depois disso, o código que lê format_version volta a usar o fallback (treat all as legado).

alter table public.deliveries drop column if exists format_version;
