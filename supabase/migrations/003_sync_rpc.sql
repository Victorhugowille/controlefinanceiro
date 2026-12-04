-- Etapa 3: RPC idempotente para sincronização (SECURITY INVOKER — mantém RLS ativo!)
-- Preserva category_locked = true e sinaliza possíveis conflitos com OFX/CSV sem apagar nada.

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
  v_has_cross_duplicate boolean;
begin
  if v_user_id is null or coalesce(auth.jwt()->>'aal', '') <> 'aal2' then
    raise exception 'Acesso negado: MFA (aal2) obrigatório';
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
        and t.source <> (v_item->>'source')
    ) into v_has_cross_duplicate;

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
      case when v_has_cross_duplicate then 'needs_review' else 'active' end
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
