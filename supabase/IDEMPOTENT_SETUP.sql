-- Idempotent full setup for Supabase PostgreSQL.
-- Safe to rerun; does not delete data. Run once in Supabase SQL Editor.
begin;

set search_path = public;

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

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  preferences jsonb not null default '{"theme":"light","meiAnnualLimit":81000}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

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

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('income', 'expense')),
  color text not null default '#0b7a50',
  created_at timestamptz not null default now(),
  unique (user_id, name, type)
);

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

create table if not exists public.category_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  pattern text not null,
  category_id uuid not null references public.categories(id) on delete cascade,
  priority integer not null default 10,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  monthly_limit numeric(14, 2) not null check (monthly_limit > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, category_id)
);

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

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  details text,
  created_at timestamptz not null default now()
);

create index if not exists idx_accounts_user_id on public.accounts(user_id);
create index if not exists idx_categories_user_id on public.categories(user_id);
create index if not exists idx_transactions_user_date on public.transactions(user_id, transaction_date desc);
create index if not exists idx_transactions_user_category on public.transactions(user_id, category_id);
create index if not exists idx_transactions_user_account on public.transactions(user_id, account_id);
create index if not exists idx_transactions_user_status on public.transactions(user_id, status);
create index if not exists idx_category_rules_user_prio on public.category_rules(user_id, priority asc);
create index if not exists idx_budgets_user_id on public.budgets(user_id);
create index if not exists idx_sync_history_user_last on public.sync_history(user_id, last_sync desc);
create index if not exists idx_audit_log_user_created on public.audit_log(user_id, created_at desc);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
drop trigger if exists trg_transactions_updated_at on public.transactions;
create trigger trg_transactions_updated_at before update on public.transactions for each row execute function public.set_updated_at();
drop trigger if exists trg_budgets_updated_at on public.budgets;
create trigger trg_budgets_updated_at before update on public.budgets for each row execute function public.set_updated_at();

create or replace function public.handle_new_user_defaults()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict (user_id) do nothing;
  insert into public.categories (user_id, name, type, color) values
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
create trigger on_auth_user_created_defaults after insert on auth.users for each row execute function public.handle_new_user_defaults();

alter table public.profiles enable row level security;
alter table public.profiles force row level security;
alter table public.accounts enable row level security;
alter table public.accounts force row level security;
alter table public.categories enable row level security;
alter table public.categories force row level security;
alter table public.transactions enable row level security;
alter table public.transactions force row level security;
alter table public.category_rules enable row level security;
alter table public.category_rules force row level security;
alter table public.budgets enable row level security;
alter table public.budgets force row level security;
alter table public.sync_history enable row level security;
alter table public.sync_history force row level security;
alter table public.audit_log enable row level security;
alter table public.audit_log force row level security;

drop policy if exists profiles_select_aal2 on public.profiles;
drop policy if exists profiles_select_own on public.profiles; create policy profiles_select_own on public.profiles for select to authenticated using (auth.uid() = user_id);
drop policy if exists profiles_insert_aal2 on public.profiles;
drop policy if exists profiles_insert_own on public.profiles; create policy profiles_insert_own on public.profiles for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists profiles_update_aal2 on public.profiles;
drop policy if exists profiles_update_own on public.profiles; create policy profiles_update_own on public.profiles for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists profiles_delete_aal2 on public.profiles;
drop policy if exists profiles_delete_own on public.profiles; create policy profiles_delete_own on public.profiles for delete to authenticated using (auth.uid() = user_id);

drop policy if exists accounts_select_aal2 on public.accounts;
drop policy if exists accounts_select_own on public.accounts; create policy accounts_select_own on public.accounts for select to authenticated using (auth.uid() = user_id);
drop policy if exists accounts_insert_aal2 on public.accounts;
drop policy if exists accounts_insert_own on public.accounts; create policy accounts_insert_own on public.accounts for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists accounts_update_aal2 on public.accounts;
drop policy if exists accounts_update_own on public.accounts; create policy accounts_update_own on public.accounts for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists accounts_delete_aal2 on public.accounts;
drop policy if exists accounts_delete_own on public.accounts; create policy accounts_delete_own on public.accounts for delete to authenticated using (auth.uid() = user_id);

drop policy if exists categories_select_aal2 on public.categories;
drop policy if exists categories_select_own on public.categories; create policy categories_select_own on public.categories for select to authenticated using (auth.uid() = user_id);
drop policy if exists categories_insert_aal2 on public.categories;
drop policy if exists categories_insert_own on public.categories; create policy categories_insert_own on public.categories for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists categories_update_aal2 on public.categories;
drop policy if exists categories_update_own on public.categories; create policy categories_update_own on public.categories for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists categories_delete_aal2 on public.categories;
drop policy if exists categories_delete_own on public.categories; create policy categories_delete_own on public.categories for delete to authenticated using (auth.uid() = user_id);

drop policy if exists transactions_select_aal2 on public.transactions;
drop policy if exists transactions_select_own on public.transactions; create policy transactions_select_own on public.transactions for select to authenticated using (auth.uid() = user_id);
drop policy if exists transactions_insert_aal2 on public.transactions;
drop policy if exists transactions_insert_own on public.transactions; create policy transactions_insert_own on public.transactions for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists transactions_update_aal2 on public.transactions;
drop policy if exists transactions_update_own on public.transactions; create policy transactions_update_own on public.transactions for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists transactions_delete_aal2 on public.transactions;
drop policy if exists transactions_delete_own on public.transactions; create policy transactions_delete_own on public.transactions for delete to authenticated using (auth.uid() = user_id);

drop policy if exists category_rules_select_aal2 on public.category_rules;
drop policy if exists category_rules_select_own on public.category_rules; create policy category_rules_select_own on public.category_rules for select to authenticated using (auth.uid() = user_id);
drop policy if exists category_rules_insert_aal2 on public.category_rules;
drop policy if exists category_rules_insert_own on public.category_rules; create policy category_rules_insert_own on public.category_rules for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists category_rules_update_aal2 on public.category_rules;
drop policy if exists category_rules_update_own on public.category_rules; create policy category_rules_update_own on public.category_rules for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists category_rules_delete_aal2 on public.category_rules;
drop policy if exists category_rules_delete_own on public.category_rules; create policy category_rules_delete_own on public.category_rules for delete to authenticated using (auth.uid() = user_id);

drop policy if exists budgets_select_aal2 on public.budgets;
drop policy if exists budgets_select_own on public.budgets; create policy budgets_select_own on public.budgets for select to authenticated using (auth.uid() = user_id);
drop policy if exists budgets_insert_aal2 on public.budgets;
drop policy if exists budgets_insert_own on public.budgets; create policy budgets_insert_own on public.budgets for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists budgets_update_aal2 on public.budgets;
drop policy if exists budgets_update_own on public.budgets; create policy budgets_update_own on public.budgets for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists budgets_delete_aal2 on public.budgets;
drop policy if exists budgets_delete_own on public.budgets; create policy budgets_delete_own on public.budgets for delete to authenticated using (auth.uid() = user_id);

drop policy if exists sync_history_select_aal2 on public.sync_history;
drop policy if exists sync_history_select_own on public.sync_history; create policy sync_history_select_own on public.sync_history for select to authenticated using (auth.uid() = user_id);
drop policy if exists sync_history_insert_aal2 on public.sync_history;
drop policy if exists sync_history_insert_own on public.sync_history; create policy sync_history_insert_own on public.sync_history for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists sync_history_update_aal2 on public.sync_history;
drop policy if exists sync_history_update_own on public.sync_history; create policy sync_history_update_own on public.sync_history for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists sync_history_delete_aal2 on public.sync_history;
drop policy if exists sync_history_delete_own on public.sync_history; create policy sync_history_delete_own on public.sync_history for delete to authenticated using (auth.uid() = user_id);

drop policy if exists audit_log_select_aal2 on public.audit_log;
drop policy if exists audit_log_select_own on public.audit_log; create policy audit_log_select_own on public.audit_log for select to authenticated using (auth.uid() = user_id);
drop policy if exists audit_log_insert_aal2 on public.audit_log;
drop policy if exists audit_log_insert_own on public.audit_log; create policy audit_log_insert_own on public.audit_log for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists audit_log_update_aal2 on public.audit_log;
drop policy if exists audit_log_update_own on public.audit_log; create policy audit_log_update_own on public.audit_log for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists audit_log_delete_aal2 on public.audit_log;
drop policy if exists audit_log_delete_own on public.audit_log; create policy audit_log_delete_own on public.audit_log for delete to authenticated using (auth.uid() = user_id);

alter table public.profiles alter column preferences set default '{"theme":"light"}'::jsonb;

create or replace function public.upsert_synced_transactions(rows_json jsonb)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_count integer := 0;
  v_item jsonb;
  v_has_duplicate boolean;
begin
  if v_user_id is null then
    raise exception 'Acesso negado: usuário não autenticado';
  end if;
  for v_item in select * from jsonb_array_elements(coalesce(rows_json, '[]'::jsonb)) loop
    select exists(
      select 1 from public.transactions t
      where t.user_id = v_user_id
        and t.account_id = (v_item->>'account_id')::uuid
        and t.transaction_date = (v_item->>'transaction_date')::date
        and t.amount = (v_item->>'amount')::numeric(14, 2)
        and t.external_id <> (v_item->>'external_id')
        and t.status <> 'removed_at_origin'
        and (t.source <> (v_item->>'source') or lower(t.description) = lower(v_item->>'description'))
    ) into v_has_duplicate;
    insert into public.transactions (
      user_id, account_id, external_id, source, description, amount, transaction_date,
      type, scope, category_id, category_locked, status
    ) values (
      v_user_id, (v_item->>'account_id')::uuid, v_item->>'external_id', v_item->>'source',
      v_item->>'description', (v_item->>'amount')::numeric(14, 2), (v_item->>'transaction_date')::date,
      v_item->>'type', coalesce(v_item->>'scope', 'empresa'), nullif(v_item->>'category_id', '')::uuid,
      false, case when v_has_duplicate then 'needs_review' else 'active' end
    )
    on conflict (user_id, account_id, source, external_id) do update
      set description = excluded.description,
          amount = excluded.amount,
          transaction_date = excluded.transaction_date,
          type = excluded.type,
          category_id = case when public.transactions.category_locked then public.transactions.category_id else coalesce(excluded.category_id, public.transactions.category_id) end,
          status = case when public.transactions.status = 'removed_at_origin' then 'active' else public.transactions.status end;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

commit;
