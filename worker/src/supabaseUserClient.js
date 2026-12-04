/**
 * Cliente REST para o Supabase utilizando o JWT do usuário autenticado (menor privilégio: RLS ativo).
 */

export function createSupabaseUserClient(env, userJwt, fetchFn = fetch) {
  const baseUrl = env.SUPABASE_URL.replace(/\/$/, '');
  const baseHeaders = {
    apikey: env.SUPABASE_ANON_KEY,
    Authorization: `Bearer ${userJwt}`,
    'Content-Type': 'application/json',
  };

  async function request(path, init = {}) {
    const res = await fetchFn(`${baseUrl}${path}`, {
      ...init,
      headers: {
        ...baseHeaders,
        ...(init.headers || {}),
      },
    });
    if (!res.ok) {
      throw Object.assign(new Error('Erro ao comunicar com o banco de dados.'), {
        code: `SUPABASE_HTTP_${res.status}`,
        status: 502,
      });
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  return {
    async getLatestSync() {
      const rows = await request(
        '/rest/v1/sync_history?select=last_sync,status,consent_expires_at&order=last_sync.desc&limit=1'
      );
      return Array.isArray(rows) ? rows[0] || null : null;
    },

    async getCategoriesAndRules() {
      const [categories, rules] = await Promise.all([
        request('/rest/v1/categories?select=id,name,type'),
        request('/rest/v1/category_rules?select=id,pattern,category_id,priority,enabled&order=priority.asc'),
      ]);
      return { categories: categories || [], rules: rules || [] };
    },

    async getExistingAccounts() {
      return (await request('/rest/v1/accounts?select=id,external_id,name,institution,source')) || [];
    },

    async reconcileAndUpsertAccount(userId, normalizedAcc, existingAccounts) {
      const byExternal = existingAccounts.find(
        (a) => a.source === 'pluggy' && a.external_id === normalizedAcc.external_id
      );
      if (byExternal) return byExternal.id;

      // Reconciliação caso itemId/accountId mude no Meu Pluggy: casa por nome + instituição
      const byNameAndBank = existingAccounts.find(
        (a) =>
          a.source === 'pluggy' &&
          a.name.toLowerCase() === normalizedAcc.name.toLowerCase() &&
          a.institution.toLowerCase() === normalizedAcc.institution.toLowerCase()
      );
      if (byNameAndBank) {
        await request(`/rest/v1/accounts?id=eq.${encodeURIComponent(byNameAndBank.id)}`, {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({ external_id: normalizedAcc.external_id }),
        });
        return byNameAndBank.id;
      }

      const inserted = await request(
        '/rest/v1/accounts?on_conflict=user_id,source,external_id',
        {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
          body: JSON.stringify([
            {
              user_id: userId,
              external_id: normalizedAcc.external_id,
              name: normalizedAcc.name,
              institution: normalizedAcc.institution,
              source: 'pluggy',
            },
          ]),
        }
      );
      return inserted?.[0]?.id;
    },

    async upsertTransactionsBatch(rows) {
      if (!rows.length) return 0;
      const BATCH_SIZE = 200;
      let total = 0;
      for (let i = 0; i < rows.length; i += BATCH_SIZE) {
        const chunk = rows.slice(i, i + BATCH_SIZE);
        const count = await request('/rest/v1/rpc/upsert_synced_transactions', {
          method: 'POST',
          body: JSON.stringify({ rows_json: chunk }),
        });
        total += Number(count || chunk.length);
      }
      return total;
    },

    async markRemovedAtOrigin(accountId, activeExternalIds, minDate) {
      if (!minDate || !activeExternalIds) return;
      const existing = await request(
        `/rest/v1/transactions?select=id,external_id,status&account_id=eq.${encodeURIComponent(accountId)}&source=eq.pluggy&transaction_date=gte.${encodeURIComponent(minDate)}`
      );
      const activeSet = new Set(activeExternalIds);
      const removedIds = (existing || [])
        .filter((r) => r.status === 'active' && !activeSet.has(r.external_id))
        .map((r) => r.id);

      if (removedIds.length > 0) {
        await request(
          `/rest/v1/transactions?id=in.(${removedIds.map(encodeURIComponent).join(',')})`,
          {
            method: 'PATCH',
            headers: { Prefer: 'return=minimal' },
            body: JSON.stringify({ status: 'removed_at_origin' }),
          }
        );
      }
    },

    async recordSyncHistory(userId, entry) {
      await request('/rest/v1/sync_history', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          user_id: userId,
          status: entry.status,
          transactions_imported: entry.transactions_imported ?? 0,
          error_code: entry.error_code || null,
          consent_expires_at: entry.consent_expires_at || null,
        }),
      });
    },

    async recordAudit(userId, action, details) {
      await request('/rest/v1/audit_log', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          user_id: userId,
          action,
          details,
        }),
      });
    },
  };
}
