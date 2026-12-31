-- v2_9g (31/12/2026): format_version em deliveries.
-- Regras A + B do Dr. Gabriel (sessão #3 Jurista Treinador, pós-rejeição demanda #630848ff):
--   1 = legado sem tags <documento>/<notas_ao_advogado> (parseOrFallback trata o texto inteiro)
--   2 = pós-Regras A+B (parser extrai só <documento> na exportação)
--   0 = inválida após retry (exportação bloqueada com 409)
-- Default sobe para 2 após o backfill: inserts futuros que esqueçam o campo caem em modo estrito.

alter table public.deliveries
  add column if not exists format_version smallint not null default 1;

comment on column public.deliveries.format_version is
  'Formato da saida da IA. 1=legado sem tags (exporta inteiro via parseOrFallback), 2=com tags <documento>/<notas_ao_advogado> (exporta so o bloco documento), 0=invalida apos retry (exportacao bloqueada). Default=2 (pos-backfill) forca modo estrito em novos inserts que esquecam de gravar o campo.';

alter table public.deliveries alter column format_version set default 2;
