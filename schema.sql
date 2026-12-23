-- Fresta Checklist — schema inicial
-- Rode no Supabase > SQL Editor. Cria tabelas novas (não altera nada existente).
-- Modelo multi-empresa: cada oficina é uma empresa; usuários pertencem a uma empresa
-- e só enxergam os dados dela (RLS).

create extension if not exists pgcrypto;

create table if not exists public.empresas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  cnpj text,
  telefone text,
  email text,
  criado_em timestamptz not null default now()
);

create table if not exists public.usuarios (
  id uuid primary key references auth.users(id) on delete cascade,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null,
  email text not null,
  papel text not null default 'mecanico' check (papel in ('admin', 'atendente', 'mecanico')),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table if not exists public.clientes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null,
  telefone text,
  email text,
  documento text,
  observacoes text,
  criado_em timestamptz not null default now()
);

create table if not exists public.veiculos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  marca text,
  modelo text not null,
  ano int,
  placa text,
  km int,
  criado_em timestamptz not null default now()
);

create table if not exists public.ordens_servico (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  numero bigint generated always as identity,
  cliente_id uuid not null references public.clientes(id) on delete restrict,
  veiculo_id uuid not null references public.veiculos(id) on delete restrict,
  categoria text not null default 'Revisão',
  status text not null default 'aguardando'
    check (status in ('aguardando', 'em_execucao', 'aguardando_peca', 'finalizada', 'entregue')),
  descricao text,
  valor numeric(12,2),
  arquivada boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.checklist_itens (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  ordem_servico_id uuid not null references public.ordens_servico(id) on delete cascade,
  categoria text not null default 'Geral',
  item text not null,
  status text not null default 'pendente'
    check (status in ('pendente', 'ok', 'atencao', 'nao_aplica')),
  observacao text,
  ordem int not null default 0,
  criado_em timestamptz not null default now()
);

create index if not exists idx_clientes_empresa on public.clientes(empresa_id);
create index if not exists idx_veiculos_empresa on public.veiculos(empresa_id);
create index if not exists idx_veiculos_cliente on public.veiculos(cliente_id);
create index if not exists idx_os_empresa_status on public.ordens_servico(empresa_id, status);
create index if not exists idx_os_criado on public.ordens_servico(criado_em desc);
create index if not exists idx_itens_os on public.checklist_itens(ordem_servico_id, ordem);

-- Empresa do usuário logado (security definer evita recursão nas policies).
create or replace function public.empresa_do_usuario()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select empresa_id from public.usuarios where id = auth.uid() and ativo
$$;

alter table public.empresas enable row level security;
alter table public.usuarios enable row level security;
alter table public.clientes enable row level security;
alter table public.veiculos enable row level security;
alter table public.ordens_servico enable row level security;
alter table public.checklist_itens enable row level security;

-- Policies: cada usuário só acessa dados da própria empresa.
drop policy if exists empresas_select on public.empresas;
create policy empresas_select on public.empresas for select
  using (id = public.empresa_do_usuario());

drop policy if exists usuarios_select on public.usuarios;
create policy usuarios_select on public.usuarios for select
  using (empresa_id = public.empresa_do_usuario() or id = auth.uid());

drop policy if exists clientes_all on public.clientes;
create policy clientes_all on public.clientes for all
  using (empresa_id = public.empresa_do_usuario())
  with check (empresa_id = public.empresa_do_usuario());

drop policy if exists veiculos_all on public.veiculos;
create policy veiculos_all on public.veiculos for all
  using (empresa_id = public.empresa_do_usuario())
  with check (empresa_id = public.empresa_do_usuario());

drop policy if exists os_all on public.ordens_servico;
create policy os_all on public.ordens_servico for all
  using (empresa_id = public.empresa_do_usuario())
  with check (empresa_id = public.empresa_do_usuario());

drop policy if exists itens_all on public.checklist_itens;
create policy itens_all on public.checklist_itens for all
  using (empresa_id = public.empresa_do_usuario())
  with check (empresa_id = public.empresa_do_usuario());
