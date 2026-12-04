import { maskSensitiveData } from '../lib/lgpd.js';
import { supabase } from '../lib/supabaseClient.js';

function mapTransactionRow(row) {
  return {
    id: row.id,
    accountId: row.account_id,
    externalId: row.external_id,
    source: row.source,
    description: row.description,
    amount: Number(row.amount),
    transactionDate: row.transaction_date,
    type: row.type,
    scope: row.scope,
    categoryId: row.category_id,
    categoryLocked: Boolean(row.category_locked),
    status: row.status || 'active',
  };
}

export async function recordAudit(userId, action, details) {
  if (!supabase || !userId) return;
  await supabase.from('audit_log').insert({
    user_id: userId,
    action,
    details: String(details || '').slice(0, 240),
  });
}

export async function fetchAllUserData(userId) {
  const [profileRes, accountsRes, categoriesRes, rulesRes, budgetsRes, txsRes, syncRes, auditRes] =
    await Promise.all([
      supabase.from('profiles').select('preferences').eq('user_id', userId).maybeSingle(),
      supabase.from('accounts').select('id, external_id, name, institution, source').order('name'),
      supabase.from('categories').select('id, name, type, color').order('name'),
      supabase
        .from('category_rules')
        .select('id, pattern, category_id, priority, enabled')
        .order('priority'),
      supabase.from('budgets').select('id, category_id, monthly_limit'),
      supabase
        .from('transactions')
        .select(
          'id, account_id, external_id, source, description, amount, transaction_date, type, scope, category_id, category_locked, status'
        )
        .order('transaction_date', { ascending: false })
        .limit(5000),
      supabase
        .from('sync_history')
        .select('last_sync, status, transactions_imported, error_code, consent_expires_at')
        .order('last_sync', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('audit_log')
        .select('id, action, details, created_at')
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

  const firstErr =
    profileRes.error ||
    accountsRes.error ||
    categoriesRes.error ||
    rulesRes.error ||
    budgetsRes.error ||
    txsRes.error ||
    syncRes.error ||
    auditRes.error;

  if (firstErr) {
    throw firstErr;
  }

  return {
    preferences: profileRes.data?.preferences || { theme: 'light', meiAnnualLimit: 0 },
    accounts: (accountsRes.data || []).map((a) => ({
      id: a.id,
      externalId: a.external_id,
      name: a.name,
      institution: a.institution,
      source: a.source,
    })),
    categories: categoriesRes.data || [],
    categoryRules: (rulesRes.data || []).map((r) => ({
      id: r.id,
      pattern: r.pattern,
      categoryId: r.category_id,
      priority: r.priority,
      enabled: r.enabled,
    })),
    budgets: (budgetsRes.data || []).map((b) => ({
      id: b.id,
      categoryId: b.category_id,
      monthlyLimit: Number(b.monthly_limit),
    })),
    transactions: (txsRes.data || []).map(mapTransactionRow),
    syncInfo: syncRes.data
      ? {
          status: syncRes.data.status,
          lastSync: syncRes.data.last_sync,
          transactionsImported: syncRes.data.transactions_imported,
          errorCode: syncRes.data.error_code,
          consentExpiresAt: syncRes.data.consent_expires_at,
        }
      : { status: 'idle', lastSync: null, consentExpiresAt: null, transactionsImported: 0 },
    auditLogs: (auditRes.data || []).map((a) => ({
      id: a.id,
      action: a.action,
      details: a.details,
      createdAt: a.created_at,
    })),
  };
}

export async function updateTransactionRecord(userId, txId, updates) {
  const payload = {};
  if (updates.categoryId !== undefined) payload.category_id = updates.categoryId;
  if (updates.categoryLocked !== undefined) payload.category_locked = updates.categoryLocked;
  if (updates.scope !== undefined) payload.scope = updates.scope;
  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.description !== undefined) {
    payload.description = maskSensitiveData(updates.description);
  }

  const { data, error } = await supabase
    .from('transactions')
    .update(payload)
    .eq('id', txId)
    .eq('user_id', userId)
    .select(
      'id, account_id, external_id, source, description, amount, transaction_date, type, scope, category_id, category_locked, status'
    )
    .single();
  if (error) throw error;
  return mapTransactionRow(data);
}

export async function createCategoryRecord(userId, { name, type, color }) {
  const { data, error } = await supabase
    .from('categories')
    .insert({ user_id: userId, name, type, color })
    .select('id, name, type, color')
    .single();
  if (error) throw error;
  return data;
}

export async function updateCategoryRecord(userId, categoryId, updates) {
  const { data, error } = await supabase
    .from('categories')
    .update({
      ...(updates.name !== undefined ? { name: updates.name } : {}),
      ...(updates.color !== undefined ? { color: updates.color } : {}),
    })
    .eq('id', categoryId)
    .eq('user_id', userId)
    .select('id, name, type, color')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteCategoryRecord(userId, categoryId) {
  const { error } = await supabase
    .from('categories')
    .delete()
    .eq('id', categoryId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function createCategoryRuleRecord(userId, { pattern, categoryId, priority }) {
  const { data, error } = await supabase
    .from('category_rules')
    .insert({ user_id: userId, pattern, category_id: categoryId, priority, enabled: true })
    .select('id, pattern, category_id, priority, enabled')
    .single();
  if (error) throw error;
  return {
    id: data.id,
    pattern: data.pattern,
    categoryId: data.category_id,
    priority: data.priority,
    enabled: data.enabled,
  };
}

export async function deleteCategoryRuleRecord(userId, ruleId) {
  const { error } = await supabase
    .from('category_rules')
    .delete()
    .eq('id', ruleId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function upsertBudgetRecord(userId, categoryId, monthlyLimit) {
  const { error } = await supabase
    .from('budgets')
    .upsert(
      { user_id: userId, category_id: categoryId, monthly_limit: monthlyLimit },
      { onConflict: 'user_id,category_id' }
    );
  if (error) throw error;
}

export async function deleteBudgetRecord(userId, budgetId) {
  const { error } = await supabase
    .from('budgets')
    .delete()
    .eq('id', budgetId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function upsertProfilePreferences(userId, preferences) {
  const { error } = await supabase
    .from('profiles')
    .upsert({ user_id: userId, preferences }, { onConflict: 'user_id' });
  if (error) throw error;
}

export async function ensureManualAccount(userId, accountId) {
  if (accountId && accountId !== 'manual-account') {
    return accountId;
  }
  const { data: existing, error: selErr } = await supabase
    .from('accounts')
    .select('id')
    .eq('user_id', userId)
    .eq('source', 'manual')
    .eq('external_id', 'manual-sicredi-pj')
    .maybeSingle();
  if (selErr) throw selErr;
  if (existing?.id) return existing.id;

  const { data: created, error: insErr } = await supabase
    .from('accounts')
    .insert({
      user_id: userId,
      external_id: 'manual-sicredi-pj',
      name: 'Sicredi PJ MEI (Importação Manual)',
      institution: 'Sicredi',
      source: 'manual',
    })
    .select('id')
    .single();
  if (insErr) throw insErr;
  return created.id;
}

export async function importTransactionsBatch(userId, accountId, items, sourceLabel) {
  const resolvedAccountId = await ensureManualAccount(userId, accountId);
  const rows = items.map((item) => ({
    account_id: resolvedAccountId,
    external_id: item.externalId,
    source: item.source,
    description: maskSensitiveData(item.description),
    amount: item.amount,
    transaction_date: item.transactionDate,
    type: item.type,
    scope: item.scope || 'empresa',
    category_id: item.categoryId || null,
  }));

  // RPC idempotente: atualiza registros alterados, preserva categoria travada
  // manualmente e sinaliza possíveis duplicidades com outra origem para revisão.
  const { data, error } = await supabase.rpc('upsert_synced_transactions', {
    rows_json: rows,
  });
  if (error) throw error;

  const imported = Number(data ?? rows.length);
  await recordAudit(userId, 'import', `Importação (${sourceLabel}): ${imported} registros`);
  return { imported };
}

export async function restoreUserBackup(userId, backup) {
  if (backup.preferences) {
    await upsertProfilePreferences(userId, backup.preferences);
  }
  if (Array.isArray(backup.categories) && backup.categories.length > 0) {
    for (const cat of backup.categories) {
      await supabase.from('categories').upsert(
        { id: cat.id, user_id: userId, name: cat.name, type: cat.type, color: cat.color },
        { onConflict: 'id' }
      );
    }
  }
  if (Array.isArray(backup.accounts) && backup.accounts.length > 0) {
    for (const acc of backup.accounts) {
      await supabase.from('accounts').upsert(
        {
          id: acc.id,
          user_id: userId,
          external_id: acc.externalId,
          name: acc.name,
          institution: acc.institution,
          source: acc.source || 'manual',
        },
        { onConflict: 'id' }
      );
    }
  }
  if (Array.isArray(backup.transactions) && backup.transactions.length > 0) {
    const rows = backup.transactions.map((t) => ({
      account_id: t.accountId,
      external_id: t.externalId,
      source: t.source || 'manual',
      description: maskSensitiveData(t.description),
      amount: t.amount,
      transaction_date: t.transactionDate,
      type: t.type,
      scope: t.scope || 'pessoal',
      category_id: t.categoryId || null,
    }));
    const { error } = await supabase.rpc('upsert_synced_transactions', {
      rows_json: rows,
    });
    if (error) throw error;
  }
  await recordAudit(userId, 'restore_backup', 'Restauração manual de backup JSON');
}

export async function deleteAllUserFinancialData(userId) {
  await supabase.from('transactions').delete().eq('user_id', userId);
  await supabase.from('budgets').delete().eq('user_id', userId);
  await supabase.from('category_rules').delete().eq('user_id', userId);
  await supabase.from('accounts').delete().eq('user_id', userId);
  await supabase.from('sync_history').delete().eq('user_id', userId);
  await recordAudit(userId, 'delete_all', 'Exclusão completa dos dados financeiros');
}
