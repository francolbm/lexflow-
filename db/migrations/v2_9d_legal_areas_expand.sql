-- v2_9d — Expande o enum legal_area de 12 para 22 áreas de atuação.
-- Pedido Franco 29/12/2026: lista atual fecha muitos casos; faltavam áreas
-- comuns no mercado jurídico brasileiro. Mantém slugs em snake_case.
--
-- Postgres exige ALTER TYPE ... ADD VALUE fora de bloco de transação,
-- então a migration roda cada ADD em comando próprio. Idempotente via
-- IF NOT EXISTS: pode ser aplicada mais de uma vez sem erro.

alter type public.legal_area add value if not exists 'constitucional';
alter type public.legal_area add value if not exists 'bancario_financeiro';
alter type public.legal_area add value if not exists 'medico_saude';
alter type public.legal_area add value if not exists 'propriedade_intelectual';
alter type public.legal_area add value if not exists 'eleitoral';
alter type public.legal_area add value if not exists 'agrario';
alter type public.legal_area add value if not exists 'maritimo_portuario';
alter type public.legal_area add value if not exists 'notarial_registral';
alter type public.legal_area add value if not exists 'societario';
alter type public.legal_area add value if not exists 'publico_regulatorio';
