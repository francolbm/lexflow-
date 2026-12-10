-- PennaJus v2.3 — migration A: tabela clients (Carteira de Clientes).
-- Task #28. Cliente é 1:1 com organization: mesmo CPF pode existir em 2 escritórios,
-- mas são registros separados (isolamento via RLS por organization_id).
-- Status: ativo / inativo / arquivado (arquivado some de busca padrão).
-- DELETE não é permitido (só arquivar) — sem policy de DELETE.
-- Rodar DEPOIS das v2_0* e v2_1*/v2_2*.

BEGIN;

-- unaccent pra busca por nome insensível a acento (idempotente)
CREATE EXTENSION IF NOT EXISTS unaccent;

-- Wrapper IMMUTABLE pra unaccent: a função unaccent(text) com 1 arg é STABLE porque
-- depende do dicionário default via search_path. GENERATED STORED exige IMMUTABLE.
-- Chamar unaccent com o dicionário EXPLÍCITO ('public.unaccent'::regdictionary) resolve.
CREATE OR REPLACE FUNCTION public.immutable_unaccent(text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;

-- ───────────────────────────── 1. Enums ─────────────────────────────
DO $$ BEGIN
  CREATE TYPE public.tipo_pessoa AS ENUM ('PF', 'PJ');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.cliente_status AS ENUM ('ativo', 'inativo', 'arquivado');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ───────────────────────────── 2. Tabela clients ─────────────────────────────
CREATE TABLE IF NOT EXISTS public.clients (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id        uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  tipo_pessoa            public.tipo_pessoa NOT NULL,
  nome                   text NOT NULL CHECK (btrim(nome) <> ''),
  cpf_ou_cnpj            text NOT NULL CHECK (cpf_ou_cnpj ~ '^[0-9]+$'),
  cpf_ou_cnpj_formatado  text,
  email                  text,
  telefone               text,
  endereco_completo      text,
  notas_internas         text,
  status                 public.cliente_status NOT NULL DEFAULT 'ativo',
  nome_normalized        text GENERATED ALWAYS AS (lower(public.immutable_unaccent(nome))) STORED,
  created_by             uuid NOT NULL REFERENCES auth.users(id),
  updated_by             uuid NOT NULL REFERENCES auth.users(id),
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, cpf_ou_cnpj)
);

CREATE INDEX IF NOT EXISTS idx_clients_org         ON public.clients(organization_id);
CREATE INDEX IF NOT EXISTS idx_clients_cpf_cnpj    ON public.clients(cpf_ou_cnpj);
CREATE INDEX IF NOT EXISTS idx_clients_nome        ON public.clients(nome_normalized);
CREATE INDEX IF NOT EXISTS idx_clients_org_status  ON public.clients(organization_id, status);

-- Trigger updated_at
CREATE OR REPLACE FUNCTION public.clients_set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;

DROP TRIGGER IF EXISTS trg_clients_updated_at ON public.clients;
CREATE TRIGGER trg_clients_updated_at BEFORE UPDATE ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.clients_set_updated_at();

-- ───────────────────────────── 3. RLS ─────────────────────────────
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

-- SELECT: membros ativos da org (admin, lawyer, assistant) — e staff/trainer para visão global.
CREATE POLICY clients_select_org ON public.clients FOR SELECT
  USING (public.has_org_role(organization_id, ARRAY['admin'::public.app_role, 'lawyer'::public.app_role, 'assistant'::public.app_role]));

CREATE POLICY clients_select_staff ON public.clients FOR SELECT
  USING (public.is_platform_staff() OR public.is_legal_trainer());

-- INSERT: qualquer membro operacional da org (bloqueio de jurista_treinador é no endpoint).
CREATE POLICY clients_insert_org ON public.clients FOR INSERT
  WITH CHECK (public.has_org_role(organization_id, ARRAY['admin'::public.app_role, 'lawyer'::public.app_role, 'assistant'::public.app_role])
              AND created_by = (select auth.uid())
              AND updated_by = (select auth.uid()));

-- UPDATE: idem. Mudança de status pra 'arquivado' é regra de aplicação (endpoint).
CREATE POLICY clients_update_org ON public.clients FOR UPDATE
  USING (public.has_org_role(organization_id, ARRAY['admin'::public.app_role, 'lawyer'::public.app_role, 'assistant'::public.app_role]));

-- Sem policy de DELETE: não deletar, só arquivar.

COMMIT;
