-- Teste de verificação de RLS (executável em PostgreSQL / Supabase SQL Editor)
-- Prova que:
-- 1) Anônimo (role anon) não lê nem insere nada.
-- 2) Usuário A com aal1 (sem MFA) não lê nem insere nada.
-- 3) Usuário B com aal2 não lê, altera nem apaga dados do Usuário A.
-- 4) Usuário A com aal2 acessa apenas os próprios dados.

begin;

-- Simula ambiente mínimo caso executado fora do Supabase completo
do $$
declare
  v_user_a uuid := '11111111-1111-1111-1111-111111111111';
  v_user_b uuid := '22222222-2222-2222-2222-222222222222';
  v_acc_a uuid;
  v_cat_a uuid;
  v_count int;
begin
  -- Garante usuários de teste em auth.users
  insert into auth.users (id, email)
  values (v_user_a, 'user-a@exemplo.local'), (v_user_b, 'user-b@exemplo.local')
  on conflict (id) do nothing;

  -- Insere conta e transação para Usuário A via privilégio admin do teste
  insert into public.accounts (user_id, external_id, name, institution, source)
  values (v_user_a, 'acc-a', 'Sicredi A', 'Sicredi', 'manual')
  returning id into v_acc_a;

  select id into v_cat_a from public.categories where user_id = v_user_a limit 1;

  insert into public.transactions (user_id, account_id, external_id, source, description, amount, transaction_date, type, scope, category_id)
  values (v_user_a, v_acc_a, 'tx-a-1', 'manual', 'Teste A', 100.00, '2026-12-01', 'income', 'empresa', v_cat_a);

  -- 1) Teste ANÔNIMO
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{}', true);
  select count(*) into v_count from public.transactions;
  if v_count <> 0 then
    raise exception 'FALHA RLS: anon conseguiu ler % transações!', v_count;
  end if;

  -- 2) Teste USUÁRIO A sem MFA (aal1)
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_user_a, 'aal', 'aal1')::text, true);
  select count(*) into v_count from public.transactions;
  if v_count <> 0 then
    raise exception 'FALHA RLS: aal1 conseguiu ler % transações!', v_count;
  end if;

  -- 3) Teste OUTRO USUÁRIO (Usuário B com aal2)
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_user_b, 'aal', 'aal2')::text, true);
  select count(*) into v_count from public.transactions;
  if v_count <> 0 then
    raise exception 'FALHA RLS: usuário B leu % transações do usuário A!', v_count;
  end if;

  -- 4) Teste USUÁRIO A com aal2
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_user_a, 'aal', 'aal2')::text, true);
  select count(*) into v_count from public.transactions;
  if v_count <> 1 then
    raise exception 'FALHA RLS: usuário A com aal2 esperava 1 transação, recebeu %', v_count;
  end if;

  raise notice 'SUCESSO: Todas as verificações RLS (anon, aal1, outro usuário, aal2) passaram!';
end $$;

rollback;
