-- ROLLBACK da v2_0b. Rodar ANTES do rollback da v2_0a. Tudo numa transação: ou desfaz tudo, ou nada.
-- ATENÇÃO: o mapeamento de status de volta é com perda (ver abaixo). Recria os objetos como estavam antes da v2.
BEGIN;

-- Guarda de segurança: assinaturas são prova jurídica. Se já existe alguma, o rollback NÃO apaga.
DO $$
begin
  if exists (select 1 from public.demand_signatures) then
    raise exception 'Rollback abortado: existem assinaturas gravadas em demand_signatures. Exporte-as antes (ou remova esta guarda conscientemente).';
  end if;
end $$;

-- 1. Status de volta aos valores antigos (com perda: in_supervision -> in_triage; in_lawyer_review e
--    signature_checkpoint -> in_internal_review; "delivered" e "awaiting_complement" não são recuperáveis).
UPDATE public.demands SET status = 'in_triage'           WHERE status = 'in_supervision';
UPDATE public.demands SET status = 'in_production'       WHERE status = 'in_ai_production';
UPDATE public.demands SET status = 'in_internal_review'  WHERE status IN ('in_lawyer_review','signature_checkpoint');
UPDATE public.demands SET status = 'revision_requested'  WHERE status = 'adjustments_requested';

-- 2. Trava de status volta a ser a antiga (só advogado finaliza).
DROP TRIGGER IF EXISTS trg_enforce_demand_status_roles ON public.demands;
DROP FUNCTION IF EXISTS public.enforce_demand_status_roles();

CREATE OR REPLACE FUNCTION public.enforce_lawyer_finalizes_demand()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
begin
  if NEW.status = 'finalized' and OLD.status is distinct from 'finalized' then
    if not has_org_role(NEW.organization_id, ARRAY['lawyer']::app_role[]) then
      raise exception 'Somente um advogado pode aprovar/finalizar a demanda.'
        using errcode = 'check_violation';
    end if;
  end if;
  return NEW;
end;
$function$;
CREATE TRIGGER trg_enforce_lawyer_finalizes BEFORE UPDATE ON public.demands
  FOR EACH ROW EXECUTE FUNCTION public.enforce_lawyer_finalizes_demand();

-- 3. Tabela de assinatura (vazia, garantido pela guarda acima).
DROP TABLE IF EXISTS public.demand_signatures;
DROP FUNCTION IF EXISTS public.validate_signature_insert();
DROP FUNCTION IF EXISTS public.signature_immutable();

-- 4. Leitura de versões como antes (sem 'assistant').
CREATE OR REPLACE FUNCTION public.can_read_delivery(_delivery_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  select exists (
    select 1
    from public.deliveries de
    join public.demands d on d.id = de.demand_id
    where de.id = _delivery_id
      and (
        public.has_org_role(de.organization_id, array['admin'::public.app_role, 'lawyer'::public.app_role])
        or (
          de.visible_to_client = true
          and d.client_user_id = auth.uid()
        )
      )
  );
$function$;

-- 5. Papel revisor (perde só a marcação is_reviewer, que é recriável).
DROP FUNCTION IF EXISTS public.has_org_reviewer(uuid);
ALTER TABLE public.organization_members DROP COLUMN IF EXISTS is_reviewer;

COMMIT;
