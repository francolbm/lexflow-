-- PennaJus v2 (self-service) — migration B: papéis, mapeamento de status, assinatura com cerco.
-- Rodar DEPOIS da migration A.

-- ───────────────────────────── 1. Papel "Advogado Revisor" ─────────────────────────────
-- Revisor = membro ativo com is_reviewer = true (o dono/admin pode acumular).
-- Assistente = role 'assistant' (já existe no enum app_role).
ALTER TABLE public.organization_members
  ADD COLUMN IF NOT EXISTS is_reviewer boolean NOT NULL DEFAULT false;

-- Backfill: todo advogado atual é revisor; o admin da conta de teste pro@ também.
UPDATE public.organization_members SET is_reviewer = true WHERE role = 'lawyer';
UPDATE public.organization_members om SET is_reviewer = true
  FROM public.profiles p
  WHERE p.id = om.user_id AND p.email = 'pro@pennajus.com' AND om.role = 'admin';

CREATE OR REPLACE FUNCTION public.has_org_reviewer(_org_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  select exists (
    select 1 from public.organization_members om
    where om.organization_id = _org_id and om.user_id = auth.uid()
      and om.status = 'active' and om.is_reviewer = true
  );
$$;

-- O assistente também lê as versões (rascunhos da IA) da própria organização.
CREATE OR REPLACE FUNCTION public.can_read_delivery(_delivery_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  select exists (
    select 1
    from public.deliveries de
    join public.demands d on d.id = de.demand_id
    where de.id = _delivery_id
      and (
        public.has_org_role(de.organization_id, array['admin'::public.app_role, 'lawyer'::public.app_role, 'assistant'::public.app_role])
        or (de.visible_to_client = true and d.client_user_id = auth.uid())
      )
  );
$$;

-- ───────────────────────────── 2. Status: mapeia os legados ─────────────────────────────
-- (a demanda de teste 8d616525 está 'received' e não muda)
UPDATE public.demands SET status = 'in_supervision'        WHERE status IN ('in_triage','awaiting_complement');
UPDATE public.demands SET status = 'in_ai_production'      WHERE status = 'in_production';
UPDATE public.demands SET status = 'in_lawyer_review'      WHERE status IN ('in_internal_review','delivered');
UPDATE public.demands SET status = 'adjustments_requested' WHERE status = 'revision_requested';
-- received, finalized, archived, deletion_requested: iguais. demand_status_history é texto histórico: não mexe.

-- ───────────────────────────── 3. Assinatura (cerco jurídico) ─────────────────────────────
CREATE TABLE IF NOT EXISTS public.demand_signatures (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  demand_id             uuid NOT NULL UNIQUE REFERENCES public.demands(id) ON DELETE CASCADE,
  organization_id       uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  delivery_id           uuid NOT NULL REFERENCES public.deliveries(id),  -- NO ACTION: checado no fim do comando, não atrapalha a exclusão em cascata da demanda
  signed_by             uuid NOT NULL REFERENCES auth.users(id),
  signed_at             timestamptz NOT NULL DEFAULT now(),
  signature_declaration text NOT NULL,
  oab_number            text,
  oab_uf                text,
  oab_validated_at      timestamptz NOT NULL,
  oab_validation_source text NOT NULL DEFAULT 'stub',
  ip_address            text,
  user_agent            text
);
CREATE INDEX IF NOT EXISTS demand_signatures_org_idx ON public.demand_signatures(organization_id);

ALTER TABLE public.demand_signatures ENABLE ROW LEVEL SECURITY;
-- Só leitura para a organização e para a equipe. SEM policy de INSERT/UPDATE/DELETE:
-- a assinatura só é gravada pela rota /sign (chave de serviço, depois de validar papel, OAB e declaração).
CREATE POLICY demand_signatures_select_org ON public.demand_signatures FOR SELECT
  USING (public.has_org_role(organization_id, ARRAY['admin'::public.app_role,'lawyer'::public.app_role,'assistant'::public.app_role]));
CREATE POLICY demand_signatures_select_staff ON public.demand_signatures FOR SELECT
  USING (public.is_platform_staff());

-- Quem assina precisa ser membro ativo e revisor da organização da demanda.
CREATE OR REPLACE FUNCTION public.validate_signature_insert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
begin
  if not exists (select 1 from public.organization_members om
                 where om.organization_id = NEW.organization_id and om.user_id = NEW.signed_by
                   and om.status = 'active' and om.is_reviewer = true) then
    raise exception 'Somente um Advogado Revisor da organização pode assinar.' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.demands d where d.id = NEW.demand_id and d.organization_id = NEW.organization_id) then
    raise exception 'Demanda não pertence à organização.' using errcode = 'check_violation';
  end if;
  if coalesce(btrim(NEW.signature_declaration), '') = '' then
    raise exception 'Declaração de revisão é obrigatória.' using errcode = 'check_violation';
  end if;
  return NEW;
end $$;
CREATE TRIGGER trg_validate_signature_insert BEFORE INSERT ON public.demand_signatures
  FOR EACH ROW EXECUTE FUNCTION public.validate_signature_insert();

-- Imutável: nunca UPDATE; DELETE só em cascata (exclusão da demanda/escritório), nunca direto.
CREATE OR REPLACE FUNCTION public.signature_immutable() RETURNS trigger
LANGUAGE plpgsql AS $$
begin
  if TG_OP = 'UPDATE' then
    raise exception 'Assinatura é imutável.' using errcode = 'check_violation';
  end if;
  if pg_trigger_depth() = 1 then
    raise exception 'Assinatura não pode ser apagada diretamente.' using errcode = 'check_violation';
  end if;
  return OLD;
end $$;
CREATE TRIGGER trg_signature_immutable BEFORE UPDATE OR DELETE ON public.demand_signatures
  FOR EACH ROW EXECUTE FUNCTION public.signature_immutable();

-- ───────────────────────────── 4. Trava no banco: quem muda qual status ─────────────────────────────
-- Substitui enforce_lawyer_finalizes_demand.
--  • finalized: só existe com assinatura gravada (vale para QUALQUER caminho, inclusive chave de serviço).
--  • signature_checkpoint / adjustments_requested: sessão de usuário precisa ser revisor.
--    (auth.uid() nulo = chave de serviço, que passa pelas rotas já com o papel checado.)
CREATE OR REPLACE FUNCTION public.enforce_demand_status_roles() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
begin
  if NEW.status IS NOT DISTINCT FROM OLD.status then return NEW; end if;

  if NEW.status = 'finalized' then
    if not exists (select 1 from public.demand_signatures s where s.demand_id = NEW.id) then
      raise exception 'A demanda só pode ser finalizada após a assinatura do Advogado Revisor.' using errcode = 'check_violation';
    end if;
  elsif NEW.status in ('signature_checkpoint','adjustments_requested') and auth.uid() is not null then
    if not public.has_org_reviewer(NEW.organization_id) then
      raise exception 'Somente o Advogado Revisor pode executar esta ação.' using errcode = 'check_violation';
    end if;
  end if;
  return NEW;
end $$;

DROP TRIGGER IF EXISTS trg_enforce_lawyer_finalizes ON public.demands;
CREATE TRIGGER trg_enforce_demand_status_roles BEFORE UPDATE ON public.demands
  FOR EACH ROW EXECUTE FUNCTION public.enforce_demand_status_roles();
DROP FUNCTION IF EXISTS public.enforce_lawyer_finalizes_demand();
