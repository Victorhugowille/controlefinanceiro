import { verifyAuthorizedUserJwt } from './auth.js';
import { normalizePluggyAccount, normalizePluggyTransaction } from './normalize.js';
import {
  authenticatePluggy,
  fetchPluggyAccounts,
  fetchPluggyItem,
  fetchPluggyTransactionsCursor,
} from './pluggy.js';
import { buildCorsHeaders, checkRateLimit, jsonResponse } from './security.js';
import { createSupabaseUserClient } from './supabaseUserClient.js';

export function createWorkerHandler(deps = {}) {
  const fetchFn = deps.fetch || fetch;
  const verifyJwtFn = deps.verifyJwt || verifyAuthorizedUserJwt;

  return {
    async fetch(request, env = {}) {
      const url = new URL(request.url);
      const { headers: corsHeaders, originAllowed } = buildCorsHeaders(request, env);

      if (request.method === 'OPTIONS') {
        if (!originAllowed) {
          return jsonResponse({ error: 'Origem não autorizada.' }, 403, corsHeaders);
        }
        return new Response(null, { status: 204, headers: corsHeaders });
      }

      if (request.method === 'GET' && url.pathname === '/health') {
        return jsonResponse({ ok: true, service: 'meu-controle-financeiro-worker' }, 200, corsHeaders);
      }

      if (!originAllowed) {
        return jsonResponse({ error: 'Origem não autorizada.' }, 403, corsHeaders);
      }

      if (request.method === 'POST' && url.pathname === '/sync') {
        const clientIp = request.headers.get('CF-Connecting-IP') || 'local';
        const rateCheck = checkRateLimit(clientIp, env);
        if (!rateCheck.allowed) {
          corsHeaders.set('Retry-After', String(rateCheck.retryAfterSeconds));
          return jsonResponse(
            { error: 'Muitas requisições em sequência. Tente novamente em instantes.' },
            429,
            corsHeaders
          );
        }

        const auth = await verifyJwtFn(request, env, deps.authOptions);
        if (!auth.ok) {
          return jsonResponse({ error: auth.error }, auth.status, corsHeaders);
        }

        if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
          return jsonResponse({ error: 'Configuração do banco ausente.' }, 500, corsHeaders);
        }

        const supa = createSupabaseUserClient(env, auth.token, fetchFn);

        try {
          // Respeita intervalo mínimo entre sincronizações
          const minIntervalSec = Number(env.MIN_SYNC_INTERVAL_SECONDS || 300);
          const latestSync = await supa.getLatestSync();
          if (latestSync?.last_sync) {
            const elapsedSec = (Date.now() - new Date(latestSync.last_sync).getTime()) / 1000;
            if (elapsedSec < minIntervalSec) {
              const waitSec = Math.ceil(minIntervalSec - elapsedSec);
              corsHeaders.set('Retry-After', String(waitSec));
              return jsonResponse(
                {
                  error: `Aguarde ${waitSec}s antes de buscar movimentações novamente.`,
                },
                429,
                corsHeaders
              );
            }
          }

          const apiKey = await authenticatePluggy(env, fetchFn);
          const item = await fetchPluggyItem(apiKey, env.PLUGGY_ITEM_ID, fetchFn);

          if (item.errorCode === 'USER_AUTHORIZATION_EXPIRED') {
            await supa.recordSyncHistory(auth.userId, {
              status: 'expired',
              transactions_imported: 0,
              error_code: 'USER_AUTHORIZATION_EXPIRED',
              consent_expires_at: item.consentExpiresAt,
            });
            return jsonResponse(
              { error: 'Autorização no Meu Pluggy expirada. Renove o consentimento no portal.' },
              409,
              corsHeaders
            );
          }

          const pluggyAccounts = await fetchPluggyAccounts(apiKey, env.PLUGGY_ITEM_ID, fetchFn);
          const existingAccounts = await supa.getExistingAccounts();
          const { categories, rules } = await supa.getCategoriesAndRules();

          const defaultCatIds = {
            expense: categories.find((c) => c.name === 'Outros')?.id || null,
            income: categories.find((c) => c.type === 'income')?.id || null,
          };

          // Limite de subrequests no plano gratuito (50): divide páginas entre contas
          const perAccountMaxPages = Math.max(2, Math.floor(20 / Math.max(1, pluggyAccounts.length)));
          let totalImported = 0;
          let anyTruncated = false;
          let failedAccounts = 0;
          let processedAccounts = 0;
          let lastAccountError = null;

          for (const rawAcc of pluggyAccounts) {
            try {
              const normAcc = normalizePluggyAccount(rawAcc);
              const dbAccountId = await supa.reconcileAndUpsertAccount(
                auth.userId,
                normAcc,
                existingAccounts
              );
              if (!dbAccountId) {
                failedAccounts += 1;
                continue;
              }

              const txPageResult = await fetchPluggyTransactionsCursor(
                apiKey,
                rawAcc.id,
                { maxPages: perAccountMaxPages },
                fetchFn
              );
              if (txPageResult.truncated) anyTruncated = true;

              const normalizedRows = txPageResult.results
                .filter((t) => t.date)
                .map((t) =>
                  normalizePluggyTransaction(
                    t,
                    { dbId: dbAccountId, accountType: normAcc.accountType },
                    rules,
                    defaultCatIds
                  )
                );

              const imported = await supa.upsertTransactionsBatch(normalizedRows);
              totalImported += imported;
              processedAccounts += 1;

              if (!txPageResult.truncated && normalizedRows.length > 0) {
                const minDate = normalizedRows
                  .map((r) => r.transaction_date)
                  .sort()[0];
                await supa.markRemovedAtOrigin(
                  dbAccountId,
                  normalizedRows.map((r) => r.external_id),
                  minDate
                );
              }
            } catch (accountErr) {
              failedAccounts += 1;
              lastAccountError = accountErr;
              console.error(
                JSON.stringify({
                  event: 'account_sync_failed',
                  code: accountErr.code || 'ACCOUNT_SYNC_ERROR',
                })
              );
            }
          }

          // Se nenhuma conta pôde ser processada, propaga o erro original.
          if (pluggyAccounts.length > 0 && processedAccounts === 0) {
            throw (
              lastAccountError ||
              Object.assign(new Error('Nenhuma conta pôde ser sincronizada.'), {
                code: 'PLUGGY_ACCOUNTS_UNAVAILABLE',
                status: 502,
              })
            );
          }

          const syncStatus = anyTruncated || failedAccounts > 0 ? 'partial' : 'success';
          await supa.recordSyncHistory(auth.userId, {
            status: syncStatus,
            transactions_imported: totalImported,
            consent_expires_at: item.consentExpiresAt,
          });
          await supa.recordAudit(
            auth.userId,
            'sync_pluggy',
            `Sincronização (${syncStatus}): ${totalImported} registros processados`
          );

          console.info(
            JSON.stringify({
              event: 'sync_completed',
              status: syncStatus,
              count: totalImported,
              failedAccounts,
            })
          );

          return jsonResponse(
            {
              ok: true,
              status: syncStatus,
              imported: totalImported,
              failedAccounts,
              consentExpiresAt: item.consentExpiresAt,
            },
            200,
            corsHeaders
          );
        } catch (err) {
          const code = err.code || 'SYNC_INTERNAL_ERROR';
          const status = err.status || 500;
          console.error(JSON.stringify({ event: 'sync_failed', code }));
          try {
            await supa.recordSyncHistory(auth.userId, {
              status: status === 429 ? 'rate_limited' : 'error',
              transactions_imported: 0,
              error_code: code,
            });
          } catch {
            // Não propaga erro secundário
          }
          return jsonResponse(
            {
              error:
                status < 500
                  ? err.message
                  : 'Não foi possível concluir a sincronização no momento.',
              code,
            },
            status,
            corsHeaders
          );
        }
      }

      return jsonResponse({ error: 'Rota não encontrada.' }, 404, corsHeaders);
    },
  };
}

export default createWorkerHandler();
