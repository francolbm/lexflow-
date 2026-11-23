-- PennaJus v2 (self-service) — migration A: novos valores do enum demand_status.
-- Precisa ser uma migration SEPARADA: o Postgres não deixa usar um valor de enum
-- na mesma transação em que ele foi adicionado.
-- Não remove nenhum valor antigo (o Postgres não permite); os legados ficam sem uso.

ALTER TYPE public.demand_status ADD VALUE IF NOT EXISTS 'in_ai_production';
ALTER TYPE public.demand_status ADD VALUE IF NOT EXISTS 'in_supervision';
ALTER TYPE public.demand_status ADD VALUE IF NOT EXISTS 'in_lawyer_review';
ALTER TYPE public.demand_status ADD VALUE IF NOT EXISTS 'adjustments_requested';
ALTER TYPE public.demand_status ADD VALUE IF NOT EXISTS 'signature_checkpoint';
