-- Etapa 3: Políticas RLS obrigatórias em todas as tabelas
-- Exige usuário autenticado (auth.uid() = user_id) E segundo fator concluído (aal2).

-- Habilita e força RLS mesmo para donos das tabelas (exceto superuser/bypassrls)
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

-- Helper inline padrão em todas as políticas:
-- auth.uid() = user_id AND (auth.jwt()->>'aal') = 'aal2'

-- 1. profiles
create policy profiles_select_aal2 on public.profiles
  for select to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy profiles_insert_aal2 on public.profiles
  for insert to authenticated
  with check (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy profiles_update_aal2 on public.profiles
  for update to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2')
  with check (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy profiles_delete_aal2 on public.profiles
  for delete to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

-- 2. accounts
create policy accounts_select_aal2 on public.accounts
  for select to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy accounts_insert_aal2 on public.accounts
  for insert to authenticated
  with check (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy accounts_update_aal2 on public.accounts
  for update to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2')
  with check (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy accounts_delete_aal2 on public.accounts
  for delete to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

-- 3. categories
create policy categories_select_aal2 on public.categories
  for select to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy categories_insert_aal2 on public.categories
  for insert to authenticated
  with check (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy categories_update_aal2 on public.categories
  for update to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2')
  with check (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy categories_delete_aal2 on public.categories
  for delete to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

-- 4. transactions
create policy transactions_select_aal2 on public.transactions
  for select to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy transactions_insert_aal2 on public.transactions
  for insert to authenticated
  with check (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy transactions_update_aal2 on public.transactions
  for update to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2')
  with check (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy transactions_delete_aal2 on public.transactions
  for delete to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

-- 5. category_rules
create policy category_rules_select_aal2 on public.category_rules
  for select to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy category_rules_insert_aal2 on public.category_rules
  for insert to authenticated
  with check (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy category_rules_update_aal2 on public.category_rules
  for update to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2')
  with check (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy category_rules_delete_aal2 on public.category_rules
  for delete to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

-- 6. budgets
create policy budgets_select_aal2 on public.budgets
  for select to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy budgets_insert_aal2 on public.budgets
  for insert to authenticated
  with check (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy budgets_update_aal2 on public.budgets
  for update to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2')
  with check (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy budgets_delete_aal2 on public.budgets
  for delete to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

-- 7. sync_history
create policy sync_history_select_aal2 on public.sync_history
  for select to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy sync_history_insert_aal2 on public.sync_history
  for insert to authenticated
  with check (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy sync_history_update_aal2 on public.sync_history
  for update to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2')
  with check (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy sync_history_delete_aal2 on public.sync_history
  for delete to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

-- 8. audit_log
create policy audit_log_select_aal2 on public.audit_log
  for select to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy audit_log_insert_aal2 on public.audit_log
  for insert to authenticated
  with check (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy audit_log_update_aal2 on public.audit_log
  for update to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2')
  with check (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');

create policy audit_log_delete_aal2 on public.audit_log
  for delete to authenticated
  using (auth.uid() = user_id and (auth.jwt()->>'aal') = 'aal2');
