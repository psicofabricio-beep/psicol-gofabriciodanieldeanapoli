-- ==========================================================================
-- PSICOLOGIA & CUIDADO — Esquema do banco de dados (Supabase / PostgreSQL)
-- Como usar: painel do Supabase → SQL Editor → New query → cole tudo → Run
-- Seguro para rodar várias vezes (idempotente).
-- ==========================================================================

create extension if not exists "pgcrypto";

-- --------------------------------------------------------------------------
-- 1. PROFISSIONAIS (criado automaticamente ao cadastrar login)
-- --------------------------------------------------------------------------
create table if not exists public.profissionais (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null default 'Profissional',
  crp text,
  telefone text,
  email text,
  criado_em timestamptz not null default now()
);

-- --------------------------------------------------------------------------
-- 2. PACIENTES
-- --------------------------------------------------------------------------
create table if not exists public.pacientes (
  id uuid primary key default gen_random_uuid(),
  profissional_id uuid not null references public.profissionais(id) on delete cascade,
  nome text not null,
  telefone text,
  email text,
  nascimento date,
  observacoes text,
  status text not null default 'ativo' check (status in ('ativo','inativo')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists idx_pacientes_prof  on public.pacientes(profissional_id);
create index if not exists idx_pacientes_nome  on public.pacientes(profissional_id, nome);

-- --------------------------------------------------------------------------
-- 3. DISPONIBILIDADE (regras de horário por dia da semana)
-- --------------------------------------------------------------------------
create table if not exists public.disponibilidade (
  id uuid primary key default gen_random_uuid(),
  profissional_id uuid not null references public.profissionais(id) on delete cascade,
  dia_semana int not null check (dia_semana between 0 and 6), -- 0=domingo
  inicio time not null,
  fim time not null,
  intervalo_min int not null default 60 check (intervalo_min between 15 and 480),
  ativo boolean not null default true,
  unique (profissional_id, dia_semana)
);

-- --------------------------------------------------------------------------
-- 4. AGENDAMENTOS
--    A constraint unique (profissional_id, data_hora) é o que BLOQUEIA
--    horário em tempo real: se duas pessoas tentarem o mesmo, a segunda
--    recebe erro 23505 e a vaga não é duplicada.
-- --------------------------------------------------------------------------
create table if not exists public.agendamentos (
  id uuid primary key default gen_random_uuid(),
  profissional_id uuid not null references public.profissionais(id) on delete cascade,
  paciente_id uuid references public.pacientes(id) on delete set null,
  data_hora timestamptz not null,
  duracao_min int not null default 60,
  tipo text not null default 'presencial' check (tipo in ('presencial','online')),
  status text not null default 'solicitado'
         check (status in ('solicitado','confirmado','cancelado','concluido')),
  origem text not null default 'painel' check (origem in ('painel','site')),
  paciente_nome text,
  paciente_contato text,
  notas text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint horario_unico unique (profissional_id, data_hora)
);

create index if not exists idx_agenda_prof_data on public.agendamentos(profissional_id, data_hora);
create index if not exists idx_agenda_status     on public.agendamentos(profissional_id, status);

-- --------------------------------------------------------------------------
-- 5. updated_at automático
-- --------------------------------------------------------------------------
create or replace function public.marcar_atualizado()
returns trigger language plpgsql as $$
begin
  new.atualizado_em = now();
  return new;
end; $$;

drop trigger if exists trg_pacientes_atualizado on public.pacientes;
create trigger trg_pacientes_atualizado before update on public.pacientes
  for each row execute function public.marcar_atualizado();

drop trigger if exists trg_agenda_atualizado on public.agendamentos;
create trigger trg_agenda_atualizado before update on public.agendamentos
  for each row execute function public.marcar_atualizado();

-- --------------------------------------------------------------------------
-- 6. Ao criar login, cria o perfil do profissional
-- --------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profissionais (id, nome, email)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'nome',''), split_part(new.email,'@',1)),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- --------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY (cada profissional só vê os próprios dados)
-- --------------------------------------------------------------------------
alter table public.profissionais  enable row level security;
alter table public.pacientes      enable row level security;
alter table public.disponibilidade enable row level security;
alter table public.agendamentos   enable row level security;

-- Perfil: cada um edita o próprio
drop policy if exists "perfil proprio" on public.profissionais;
create policy "perfil proprio" on public.profissionais
  for all to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Pacientes: dono tem acesso total
drop policy if exists "pacientes dono" on public.pacientes;
create policy "pacientes dono" on public.pacientes
  for all to authenticated
  using (profissional_id = (select auth.uid()))
  with check (profissional_id = (select auth.uid()));

-- Disponibilidade: dono gerencia; anônimo pode LER as regras (pública)
drop policy if exists "disponibilidade dono" on public.disponibilidade;
create policy "disponibilidade dono" on public.disponibilidade
  for all to authenticated
  using (profissional_id = (select auth.uid()))
  with check (profissional_id = (select auth.uid()));

drop policy if exists "disponibilidade leitura publica" on public.disponibilidade;
create policy "disponibilidade leitura publica" on public.disponibilidade
  for select to anon using (true);

-- Agendamentos: dono gerencia; anônimo SÓ insere solicitação de site
drop policy if exists "agenda dono" on public.agendamentos;
create policy "agenda dono" on public.agendamentos
  for all to authenticated
  using (profissional_id = (select auth.uid()))
  with check (profissional_id = (select auth.uid()));

drop policy if exists "solicitar agendamento pelo site" on public.agendamentos;
create policy "solicitar agendamento pelo site" on public.agendamentos
  for insert to anon
  with check (
    status = 'solicitado'
    and origem = 'site'
    and paciente_nome is not null
    and paciente_contato is not null
  );

-- --------------------------------------------------------------------------
-- 8. VIEWS PÚBLICAS (o site de agendamento nunca vê dados sensíveis)
--    Views executam com permissão do dono → anônimo lê só o que está aqui.
-- --------------------------------------------------------------------------
create or replace view public.profissionais_publicos as
  select id, nome, crp from public.profissionais;

create or replace view public.slots_publicos as
  select profissional_id, data_hora, duracao_min, status
  from public.agendamentos
  where status in ('solicitado','confirmado');

grant select on public.profissionais_publicos to anon;
grant select on public.slots_publicos        to anon;
grant select on public.disponibilidade       to anon;
grant insert on public.agendamentos          to anon;

-- --------------------------------------------------------------------------
-- 9. TEMPO REAL (agenda e pacientes atualizam em todos os dispositivos)
-- --------------------------------------------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.agendamentos;
exception when others then null; end $$;

do $$
begin
  alter publication supabase_realtime add table public.pacientes;
exception when others then null; end $$;

-- --------------------------------------------------------------------------
-- 10. Verificação (roda sem erro = tudo certo)
-- --------------------------------------------------------------------------
select
  (select count(*) from information_schema.tables
     where table_schema='public' and table_name in
     ('profissionais','pacientes','disponibilidade','agendamentos')) as tabelas_ok,
  (select count(*) from pg_policies where schemaname='public') as politicas_ok;
