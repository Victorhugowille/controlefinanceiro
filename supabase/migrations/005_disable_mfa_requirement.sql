-- Etapa 14: login apenas com e-mail e senha (sem segunda etapa / MFA)
--
-- ATENÇÃO — decisão consciente do titular:
--   As políticas anteriores exigiam (auth.jwt()->>'aal') = 'aal2'. Sem MFA a sessão
--   fica em 'aal1' e a RLS bloquearia todos os dados. Esta migração REMOVE essa
--   exigência para permitir o uso somente com e-mail + senha.
--
--   O isolamento entre usuários continua garantido por auth.uid() = user_id.
--   Não há cadastro público (deve permanecer desativado no Supabase Auth) e o
--   Worker continua limitando o acesso a ALLOWED_USER_ID.
--
-- Para reverter: recriar as políticas com "and (auth.jwt()->>'aal') = 'aal2'"
-- e restaurar a checagem de aal2 na função upsert_synced_transactions.
--
-- Idempotente: pode ser executada mais de uma vez.

-- Remove as políticas antigas (com MFA) e eventuais versões desta migração.
drop policy if exists profiles_select_aal2 on public.profiles;
drop policy if exists profiles_insert_aal2 on public.profiles;
drop policy if exists profiles_update_aal2 on public.profiles;
drop policy if exists profiles_delete_aal2 on public.profiles;

drop policy if exists accounts_select_aal2 on public.accounts;
drop policy if exists accounts_insert_aal2 on public.accounts;
drop policy if exists accounts_update_aal2 on public.accounts;
drop policy if exists accounts_delete_aal2 on public.accounts;

drop policy if exists categories_select_aal2 on public.categories;
drop policy if exists categories_insert_aal2 on public.categories;
drop policy if exists categories_update_aal2 on public.categories;
drop policy if exists categories_delete_aal2 on public.categories;

drop policy if exists transactions_select_aal2 on public.transactions;
drop policy if exists transactions_insert_aal2 on public.transactions;
drop policy if exists transactions_update_aal2 on public.transactions;
drop policy if exists transactions_delete_aal2 on public.transactions;

drop policy if exists category_rules_select_aal2 on public.category_rules;
drop policy if exists category_rules_insert_aal2 on public.category_rules;
drop policy if exists category_rules_update_aal2 on public.category_rules;
drop policy if exists category_rules_delete_aal2 on public.category_rules;

drop policy if exists budgets_select_aal2 on public.budgets;
drop policy if exists budgets_insert_aal2 on public.budgets;
drop policy if exists budgets_update_aal2 on public.budgets;
drop policy if exists budgets_delete_aal2 on public.budgets;

drop policy if exists sync_history_select_aal2 on public.sync_history;
drop policy if exists sync_history_insert_aal2 on public.sync_history;
drop policy if exists sync_history_update_aal2 on public.sync_history;
drop policy if exists sync_history_delete_aal2 on public.sync_history;

drop policy if exists audit_log_select_aal2 on public.audit_log;
drop policy if exists audit_log_insert_aal2 on public.audit_log;
drop policy if exists audit_log_update_aal2 on public.audit_log;
drop policy if exists audit_log_delete_aal2 on public.audit_log;

drop policy if exists profiles_select_own on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
drop policy if exists profiles_delete_own on public.profiles;

drop policy if exists accounts_select_own on public.accounts;
drop policy if exists accounts_insert_own on public.accounts;
drop policy if exists accounts_update_own on public.accounts;
drop policy if exists accounts_delete_own on public.accounts;

drop policy if exists categories_select_own on public.categories;
drop policy if exists categories_insert_own on public.categories;
drop policy if exists categories_update_own on public.categories;
drop policy if exists categories_delete_own on public.categories;

drop policy if exists transactions_select_own on public.transactions;
drop policy if exists transactions_insert_own on public.transactions;
drop policy if exists transactions_update_own on public.transactions;
drop policy if exists transactions_delete_own on public.transactions;

drop policy if exists category_rules_select_own on public.category_rules;
drop policy if exists category_rules_insert_own on public.category_rules;
drop policy if exists category_rules_update_own on public.category_rules;
drop policy if exists category_rules_delete_own on public.category_rules;

drop policy if exists budgets_select_own on public.budgets;
drop policy if exists budgets_insert_own on public.budgets;
drop policy if exists budgets_update_own on public.budgets;
drop policy if exists budgets_delete_own on public.budgets;

drop policy if exists sync_history_select_own on public.sync_history;
drop policy if exists sync_history_insert_own on public.sync_history;
drop policy if exists sync_history_update_own on public.sync_history;
drop policy if exists sync_history_delete_own on public.sync_history;

drop policy if exists audit_log_select_own on public.audit_log;
drop policy if exists audit_log_insert_own on public.audit_log;
drop policy if exists audit_log_update_own on public.audit_log;
drop policy if exists audit_log_delete_own on public.audit_log;

-- policies: apenas auth.uid() = user_id (sem aal2)
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (auth.uid() = user_id);
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check (auth.uid() = user_id);
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy profiles_delete_own on public.profiles
  for delete to authenticated
  using (auth.uid() = user_id);

create policy accounts_select_own on public.accounts
  for select to authenticated
  using (auth.uid() = user_id);
create policy accounts_insert_own on public.accounts
  for insert to authenticated
  with check (auth.uid() = user_id);
create policy accounts_update_own on public.accounts
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy accounts_delete_own on public.accounts
  for delete to authenticated
  using (auth.uid() = user_id);

create policy categories_select_own on public.categories
  for select to authenticated
  using (auth.uid() = user_id);
create policy categories_insert_own on public.categories
  for insert to authenticated
  with check (auth.uid() = user_id);
create policy categories_update_own on public.categories
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy categories_delete_own on public.categories
  for delete to authenticated
  using (auth.uid() = user_id);

create policy transactions_select_own on public.transactions
  for select to authenticated
  using (auth.uid() = user_id);
create policy transactions_insert_own on public.transactions
  for insert to authenticated
  with check (auth.uid() = user_id);
create policy transactions_update_own on public.transactions
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy transactions_delete_own on public.transactions
  for delete to authenticated
  using (auth.uid() = user_id);

create policy category_rules_select_own on public.category_rules
  for select to authenticated
  using (auth.uid() = user_id);
create policy category_rules_insert_own on public.category_rules
  for insert to authenticated
  with check (auth.uid() = user_id);
create policy category_rules_update_own on public.category_rules
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy category_rules_delete_own on public.category_rules
  for delete to authenticated
  using (auth.uid() = user_id);

create policy budgets_select_own on public.budgets
  for select to authenticated
  using (auth.uid() = user_id);
create policy budgets_insert_own on public.budgets
  for insert to authenticated
  with check (auth.uid() = user_id);
create policy budgets_update_own on public.budgets
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy budgets_delete_own on public.budgets
  for delete to authenticated
  using (auth.uid() = user_id);

create policy sync_history_select_own on public.sync_history
  for select to authenticated
  using (auth.uid() = user_id);
create policy sync_history_insert_own on public.sync_history
  for insert to authenticated
  with check (auth.uid() = user_id);
create policy sync_history_update_own on public.sync_history
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy sync_history_delete_own on public.sync_history
  for delete to authenticated
  using (auth.uid() = user_id);

create policy audit_log_select_own on public.audit_log
  for select to authenticated
  using (auth.uid() = user_id);
create policy audit_log_insert_own on public.audit_log
  for insert to authenticated
  with check (auth.uid() = user_id);
create policy audit_log_update_own on public.audit_log
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy audit_log_delete_own on public.audit_log
  for delete to authenticated
  using (auth.uid() = user_id);

-- RPC de sincronização: mantém o endurecimento da 004 (duplicidade por external_id
-- alterado e preservação de categoria manual), mas sem exigir MFA.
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

  for v_item in select * from jsonb_array_elements(coalesce(rows_json, '[]'::jsonb))
  loop
    select exists(
      select 1
      from public.transactions t
      where t.user_id = v_user_id
        and t.account_id = (v_item->>'account_id')::uuid
        and t.transaction_date = (v_item->>'transaction_date')::date
        and t.amount = (v_item->>'amount')::numeric(14, 2)
        and t.external_id <> (v_item->>'external_id')
        and t.status <> 'removed_at_origin'
        and (
          t.source <> (v_item->>'source')
          or lower(t.description) = lower(v_item->>'description')
        )
    ) into v_has_duplicate;

    insert into public.transactions (
      user_id,
      account_id,
      external_id,
      source,
      description,
      amount,
      transaction_date,
      type,
      scope,
      category_id,
      category_locked,
      status
    )
    values (
      v_user_id,
      (v_item->>'account_id')::uuid,
      v_item->>'external_id',
      v_item->>'source',
      v_item->>'description',
      (v_item->>'amount')::numeric(14, 2),
      (v_item->>'transaction_date')::date,
      v_item->>'type',
      coalesce(v_item->>'scope', 'empresa'),
      nullif(v_item->>'category_id', '')::uuid,
      false,
      case when v_has_duplicate then 'needs_review' else 'active' end
    )
    on conflict (user_id, account_id, source, external_id) do update
      set description = excluded.description,
          amount = excluded.amount,
          transaction_date = excluded.transaction_date,
          type = excluded.type,
          -- Nunca sobrescreve categoria editada manualmente
          category_id = case
            when public.transactions.category_locked then public.transactions.category_id
            else coalesce(excluded.category_id, public.transactions.category_id)
          end,
          status = case
            when public.transactions.status = 'removed_at_origin' then 'active'
            else public.transactions.status
          end;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;
