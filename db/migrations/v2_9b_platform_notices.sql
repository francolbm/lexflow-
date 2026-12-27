-- v2_9b: Sistema de avisos da plataforma (admin -> usuários)
-- 3 audiências: todos / organizações específicas (por CNPJ) / usuários específicos (por e-mail).
-- Fila por ordem de criação, 1 popup por vez, leitura individual por user.

begin;

create table public.platform_notices (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0 and length(title) <= 200),
  body  text not null check (length(trim(body))  > 0 and length(body)  <= 4000),
  audience_type text not null check (audience_type in ('all', 'organizations', 'users')),
  active boolean not null default true,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create index platform_notices_active_idx on public.platform_notices (active, created_at);

-- Alvos: vazio quando audience_type='all'; 1+ linhas nas outras duas modalidades.
create table public.platform_notice_targets (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid not null references public.platform_notices(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete cascade,
  user_id uuid,
  check ((organization_id is not null) <> (user_id is not null))
);
create index platform_notice_targets_notice_idx on public.platform_notice_targets (notice_id);
create index platform_notice_targets_org_idx    on public.platform_notice_targets (organization_id) where organization_id is not null;
create index platform_notice_targets_user_idx   on public.platform_notice_targets (user_id)         where user_id is not null;

create table public.platform_notice_reads (
  notice_id uuid not null references public.platform_notices(id) on delete cascade,
  user_id uuid not null,
  read_at timestamptz not null default now(),
  primary key (notice_id, user_id)
);
create index platform_notice_reads_user_idx on public.platform_notice_reads (user_id);

alter table public.platform_notices        enable row level security;
alter table public.platform_notice_targets enable row level security;
alter table public.platform_notice_reads   enable row level security;

-- Avisos: qualquer authenticated LÊ (filtro de audiência fica na RPC do próximo aviso);
-- só staff ESCREVE/ARQUIVA.
create policy "platform_notices authenticated read"
  on public.platform_notices for select
  using (auth.uid() is not null);

create policy "platform_notices staff insert"
  on public.platform_notices for insert
  with check (public.is_platform_staff() and created_by = auth.uid());

create policy "platform_notices staff update"
  on public.platform_notices for update
  using (public.is_platform_staff())
  with check (public.is_platform_staff());

-- Alvos: só staff lê/escreve (não vazam alvos de outros escritórios/usuários).
create policy "platform_notice_targets staff read"
  on public.platform_notice_targets for select
  using (public.is_platform_staff());

create policy "platform_notice_targets staff insert"
  on public.platform_notice_targets for insert
  with check (public.is_platform_staff());

-- Leituras: cada user só vê e grava a própria; staff também lê tudo pra contagem.
create policy "platform_notice_reads own or staff read"
  on public.platform_notice_reads for select
  using (user_id = auth.uid() or public.is_platform_staff());

create policy "platform_notice_reads own insert"
  on public.platform_notice_reads for insert
  with check (user_id = auth.uid());

-- RPC: próximo aviso ativo não-lido para o usuário atual, aplicando o filtro de audiência.
-- Chamada direta sem argumentos (usa auth.uid()). Retorna no máximo 1 linha.
create or replace function public.next_platform_notice_for_me()
returns table(id uuid, title text, body text, created_at timestamptz)
language sql stable security definer set search_path to 'public'
as $function$
  with me as (select auth.uid() as uid),
  my_orgs as (
    select organization_id from public.organization_members, me
     where user_id = me.uid and status = 'active'
  )
  select n.id, n.title, n.body, n.created_at
    from public.platform_notices n, me
   where n.active = true
     and not exists (
       select 1 from public.platform_notice_reads r
        where r.notice_id = n.id and r.user_id = me.uid
     )
     and (
       n.audience_type = 'all'
       or (
         n.audience_type = 'organizations'
         and exists (
           select 1 from public.platform_notice_targets t
            where t.notice_id = n.id and t.organization_id in (select organization_id from my_orgs)
         )
       )
       or (
         n.audience_type = 'users'
         and exists (
           select 1 from public.platform_notice_targets t
            where t.notice_id = n.id and t.user_id = me.uid
         )
       )
     )
   order by n.created_at asc
   limit 1
$function$;

grant execute on function public.next_platform_notice_for_me() to authenticated;

commit;
