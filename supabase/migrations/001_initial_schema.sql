-- Etapa 3: Esquema inicial do banco de dados (PostgreSQL / Supabase)
-- Todas as tabelas possuem user_id referenciando auth.users(id).

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Perfis e preferências do usuário
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  preferences jsonb not null default '{"theme":"light","meiAnnualLimit":81000}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 2. Contas financeiras (Sicredi PJ, cartões, contas manuais)
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  external_id text not null,
  name text not null,
  institution text not null default 'Sicredi',
  source text not null check (source in ('pluggy', 'ofx', 'csv', 'manual', 'demo')),
  created_at timestamptz not null default now(),
  unique (user_id, source, external_id)
);

create index if not exists idx_accounts_user_id on public.accounts(user_id);

-- 3. Categorias de despesas e receitas
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('income', 'expense')),
  color text not null default '#0b7a50',
  created_at timestamptz not null default now(),
  unique (user_id, name, type)
);

create index if not exists idx_categories_user_id on public.categories(user_id);

-- 4. Movimentações financeiras (minimizadas conforme LGPD)
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete cascade,
  external_id text not null,
  source text not null check (source in ('pluggy', 'ofx', 'csv', 'manual', 'demo')),
  description text not null,
  amount numeric(14, 2) not null,
  transaction_date date not null,
  type text not null check (type in ('income', 'expense', 'transfer')),
  scope text not null default 'pessoal' check (scope in ('pessoal', 'empresa', 'transferencia')),
  category_id uuid references public.categories(id) on delete set null,
  category_locked boolean not null default false,
  status text not null default 'active' check (status in ('active', 'removed_at_origin', 'needs_review')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, account_id, source, external_id)
);

create index if not exists idx_transactions_user_date
  on public.transactions(user_id, transaction_date desc);
create index if not exists idx_transactions_user_category
  on public.transactions(user_id, category_id);
create index if not exists idx_transactions_user_account
  on public.transactions(user_id, account_id);

create trigger trg_transactions_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

-- 5. Regras de categorização automática
create table if not exists public.category_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  pattern text not null,
  category_id uuid not null references public.categories(id) on delete cascade,
  priority integer not null default 10,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_category_rules_user_prio
  on public.category_rules(user_id, priority asc);

-- 6. Orçamento mensal por categoria
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  monthly_limit numeric(14, 2) not null check (monthly_limit > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, category_id)
);

create index if not exists idx_budgets_user_id on public.budgets(user_id);

create trigger trg_budgets_updated_at
  before update on public.budgets
  for each row execute function public.set_updated_at();

-- 7. Histórico de sincronizações
create table if not exists public.sync_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  last_sync timestamptz not null default now(),
  status text not null check (status in ('success', 'partial', 'error', 'expired', 'rate_limited')),
  transactions_imported integer not null default 0 check (transactions_imported >= 0),
  error_code text,
  consent_expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_sync_history_user_last
  on public.sync_history(user_id, last_sync desc);

-- 8. Log de auditoria (sem dados sensíveis)
create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  details text,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_log_user_created
  on public.audit_log(user_id, created_at desc);

-- Seed automático de perfil e categorias padrão ao criar usuário no Auth
create or replace function public.handle_new_user_defaults()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.categories (user_id, name, type, color)
  values
    (new.id, 'Alimentação', 'expense', '#0b7a50'),
    (new.id, 'Mercado', 'expense', '#10b981'),
    (new.id, 'Combustível', 'expense', '#f59e0b'),
    (new.id, 'Transporte', 'expense', '#0284c7'),
    (new.id, 'Moradia', 'expense', '#6366f1'),
    (new.id, 'Saúde', 'expense', '#ec4899'),
    (new.id, 'Lazer', 'expense', '#8b5cf6'),
    (new.id, 'Compras', 'expense', '#f97316'),
    (new.id, 'Serviços', 'expense', '#14b8a6'),
    (new.id, 'Outros', 'expense', '#64748b'),
    (new.id, 'Serviços MEI', 'income', '#059669')
  on conflict (user_id, name, type) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_defaults on auth.users;
create trigger on_auth_user_created_defaults
  after insert on auth.users
  for each row execute function public.handle_new_user_defaults();
