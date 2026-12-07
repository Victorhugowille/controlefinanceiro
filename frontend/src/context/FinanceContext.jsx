import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createInitialDemoState } from '../data/demoData.js';
import { applyCategoryRules } from '../lib/finance.js';
import { exportTransactionsToCsv, maskSensitiveData } from '../lib/lgpd.js';
import {
  isSupabaseConfigured,
  isSupabasePausedError,
  supabase,
  WORKER_URL,
} from '../lib/supabaseClient.js';
import * as db from '../services/supabaseData.js';

const FinanceContext = createContext(null);

const EMPTY_DATA = {
  accounts: [],
  categories: [],
  categoryRules: [],
  budgets: [],
  preferences: { theme: 'light', meiAnnualLimit: 0 },
  syncInfo: { status: 'idle', lastSync: null, consentExpiresAt: null, transactionsImported: 0 },
  auditLogs: [],
  transactions: [],
};

// Traduz códigos técnicos do Worker em orientação acionável (sem dados sensíveis).
const SYNC_ERROR_HINTS = {
  PLUGGY_NOT_CONFIGURED:
    'O Worker ainda não tem PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET e PLUGGY_ITEM_ID. Veja docs/PLUGGY_PASSO_A_PASSO.md.',
  PLUGGY_AUTH_FAILED:
    'As credenciais do Pluggy foram recusadas. Gere um novo Client Secret no Dashboard e atualize o secret do Worker.',
  ITEM_NOT_FOUND:
    'O itemId não existe mais no Pluggy. Reconecte no Meu Pluggy (conector MeuPluggy) e atualize o PLUGGY_ITEM_ID.',
  USER_AUTHORIZATION_EXPIRED:
    'A autorização de 1 ano no Meu Pluggy expirou. Reconecte pelo conector MeuPluggy para renovar.',
};

export function FinanceProvider({ children }) {
  const [mode, setMode] = useState('loading'); // 'loading' | 'unauthenticated' | 'mfa_enroll' | 'mfa_verify' | 'authenticated' | 'demo'
  const [session, setSession] = useState(null);
  const [aalInfo, setAalInfo] = useState({ currentLevel: null, nextLevel: null });
  const [data, setData] = useState(EMPTY_DATA);
  const [theme, setTheme] = useState(() => localStorage.getItem('mcf_theme') || 'light');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [supabasePaused, setSupabasePaused] = useState(false);
  const [dataError, setDataError] = useState(null);
  const lastAuditedSessionRef = useRef(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('mcf_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const loadAuthenticatedData = useCallback(async (userId) => {
    setBusy(true);
    setSupabasePaused(false);
    setDataError(null);
    try {
      const loaded = await db.fetchAllUserData(userId);
      setData(loaded);
      if (loaded.preferences?.theme) {
        setTheme(loaded.preferences.theme);
      }
    } catch (err) {
      if (isSupabasePausedError(err)) {
        setSupabasePaused(true);
      }
      // Diagnóstico sem dados financeiros: apenas código/mensagem técnica curta.
      setDataError({
        code: err?.code || err?.status || null,
        message: String(err?.message || 'erro desconhecido').slice(0, 200),
      });
      setNotice({
        type: 'danger',
        message: `Não foi possível carregar os dados financeiros${
          err?.code ? ` (código: ${err.code})` : ''
        }. Veja "Diagnóstico" em Configurações.`,
      });
    } finally {
      setBusy(false);
    }
  }, []);

  const reloadData = useCallback(async () => {
    if (session?.user?.id) {
      await loadAuthenticatedData(session.user.id);
    }
  }, [loadAuthenticatedData, session]);

  const evaluateSessionSecurity = useCallback(
    async (activeSession) => {
      if (!activeSession || !supabase) {
        setSession(null);
        setAalInfo({ currentLevel: null, nextLevel: null });
        setData(EMPTY_DATA);
        setMode('unauthenticated');
        return;
      }

      setSession(activeSession);
      try {
        const { data: aalData, error: aalError } =
          await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (aalError) throw aalError;

        const { data: factorsData } = await supabase.auth.mfa.listFactors();
        const hasVerifiedTotp = (factorsData?.totp || []).some((f) => f.status === 'verified');

        setAalInfo({
          currentLevel: aalData?.currentLevel || 'aal1',
          nextLevel: aalData?.nextLevel || 'aal1',
        });

        if (aalData?.currentLevel === 'aal2') {
          setMode('authenticated');
          if (lastAuditedSessionRef.current !== activeSession.access_token) {
            lastAuditedSessionRef.current = activeSession.access_token;
            db.recordAudit(activeSession.user.id, 'login_aal2', 'Sessão autenticada com MFA (AAL2)').catch(
              () => {}
            );
          }
          await loadAuthenticatedData(activeSession.user.id);
        } else if (hasVerifiedTotp || aalData?.nextLevel === 'aal2') {
          setData(EMPTY_DATA);
          setMode('mfa_verify');
        } else {
          setData(EMPTY_DATA);
          setMode('mfa_enroll');
        }
      } catch (err) {
        if (isSupabasePausedError(err)) {
          setSupabasePaused(true);
        }
        setMode('unauthenticated');
      }
    },
    [loadAuthenticatedData]
  );

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      // Sem Supabase configurado: inicia em modo demonstração isolado
      setData(createInitialDemoState());
      setMode('demo');
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      if (!mounted) return;
      evaluateSessionSecurity(initialSession);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      evaluateSessionSecurity(nextSession);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [evaluateSessionSecurity]);

  const enterDemoMode = useCallback(() => {
    // Nunca mistura dados reais com demonstração: zera sessão local em memória para UI demo
    setData(createInitialDemoState());
    setNotice({
      type: 'info',
      message: 'Modo DEMONSTRAÇÃO ativo com dados fictícios. Nada é enviado ao servidor.',
    });
    setMode('demo');
  }, []);

  const exitDemoMode = useCallback(async () => {
    setData(EMPTY_DATA);
    setNotice(null);
    if (isSupabaseConfigured && supabase) {
      const { data: s } = await supabase.auth.getSession();
      await evaluateSessionSecurity(s?.session || null);
    } else {
      setMode('unauthenticated');
    }
  }, [evaluateSessionSecurity]);

  const signOut = useCallback(async () => {
    if (mode === 'demo') {
      await exitDemoMode();
      return;
    }
    if (supabase) {
      await supabase.auth.signOut();
    }
    setData(EMPTY_DATA);
    setSession(null);
    setMode('unauthenticated');
  }, [exitDemoMode, mode]);

  const updateTransaction = useCallback(
    async (txId, updates) => {
      const sanitized = {
        ...updates,
        ...(updates.description !== undefined
          ? { description: maskSensitiveData(updates.description) }
          : {}),
        ...(updates.categoryId !== undefined ? { categoryLocked: true } : {}),
        ...(updates.status !== undefined ? { status: updates.status } : {}),
      };

      if (mode === 'demo') {
        setData((prev) => ({
          ...prev,
          transactions: prev.transactions.map((t) => (t.id === txId ? { ...t, ...sanitized } : t)),
        }));
        return;
      }

      if (mode === 'authenticated' && session?.user?.id) {
        const updated = await db.updateTransactionRecord(session.user.id, txId, sanitized);
        setData((prev) => ({
          ...prev,
          transactions: prev.transactions.map((t) => (t.id === txId ? updated : t)),
        }));
      }
    },
    [mode, session]
  );

  const addCategory = useCallback(
    async ({ name, type, color }) => {
      const cleanName = String(name || '').trim();
      if (!cleanName) return;
      if (mode === 'demo') {
        const created = {
          id: `cat-${Date.now()}`,
          name: cleanName,
          type: type || 'expense',
          color: color || '#0b7a50',
        };
        setData((prev) => ({ ...prev, categories: [...prev.categories, created] }));
        return;
      }
      if (mode === 'authenticated' && session?.user?.id) {
        const created = await db.createCategoryRecord(session.user.id, {
          name: cleanName,
          type: type || 'expense',
          color: color || '#0b7a50',
        });
        setData((prev) => ({ ...prev, categories: [...prev.categories, created] }));
      }
    },
    [mode, session]
  );

  const updateCategory = useCallback(
    async (categoryId, updates) => {
      if (mode === 'demo') {
        setData((prev) => ({
          ...prev,
          categories: prev.categories.map((c) => (c.id === categoryId ? { ...c, ...updates } : c)),
        }));
        return;
      }
      if (mode === 'authenticated' && session?.user?.id) {
        const updated = await db.updateCategoryRecord(session.user.id, categoryId, updates);
        setData((prev) => ({
          ...prev,
          categories: prev.categories.map((c) => (c.id === categoryId ? updated : c)),
        }));
      }
    },
    [mode, session]
  );

  const deleteCategory = useCallback(
    async (categoryId) => {
      if (mode === 'demo') {
        setData((prev) => ({
          ...prev,
          categories: prev.categories.filter((c) => c.id !== categoryId),
          budgets: prev.budgets.filter((b) => b.categoryId !== categoryId),
          categoryRules: prev.categoryRules.filter((r) => r.categoryId !== categoryId),
          transactions: prev.transactions.map((t) =>
            t.categoryId === categoryId ? { ...t, categoryId: null } : t
          ),
        }));
        return;
      }
      if (mode === 'authenticated' && session?.user?.id) {
        await db.deleteCategoryRecord(session.user.id, categoryId);
        await loadAuthenticatedData(session.user.id);
      }
    },
    [loadAuthenticatedData, mode, session]
  );

  const addCategoryRule = useCallback(
    async ({ pattern, categoryId, priority = 10 }) => {
      const cleanPattern = String(pattern || '').trim();
      if (!cleanPattern || !categoryId) return;
      if (mode === 'demo') {
        const created = {
          id: `rule-${Date.now()}`,
          pattern: cleanPattern,
          categoryId,
          priority: Number(priority) || 10,
          enabled: true,
        };
        setData((prev) => ({ ...prev, categoryRules: [...prev.categoryRules, created] }));
        return;
      }
      if (mode === 'authenticated' && session?.user?.id) {
        const created = await db.createCategoryRuleRecord(session.user.id, {
          pattern: cleanPattern,
          categoryId,
          priority: Number(priority) || 10,
        });
        setData((prev) => ({ ...prev, categoryRules: [...prev.categoryRules, created] }));
      }
    },
    [mode, session]
  );

  const deleteCategoryRule = useCallback(
    async (ruleId) => {
      if (mode === 'demo') {
        setData((prev) => ({
          ...prev,
          categoryRules: prev.categoryRules.filter((r) => r.id !== ruleId),
        }));
        return;
      }
      if (mode === 'authenticated' && session?.user?.id) {
        await db.deleteCategoryRuleRecord(session.user.id, ruleId);
        setData((prev) => ({
          ...prev,
          categoryRules: prev.categoryRules.filter((r) => r.id !== ruleId),
        }));
      }
    },
    [mode, session]
  );

  const applyRulesToExisting = useCallback(async () => {
    // Nunca sobrescreve categoria editada manualmente (categoryLocked === true)
    if (mode === 'demo') {
      let updatedCount = 0;
      setData((prev) => {
        const nextTxs = prev.transactions.map((tx) => {
          if (tx.categoryLocked) return tx;
          const matchedCat = applyCategoryRules(tx.description, prev.categoryRules, tx.categoryId);
          if (matchedCat && matchedCat !== tx.categoryId) {
            updatedCount += 1;
            return { ...tx, categoryId: matchedCat };
          }
          return tx;
        });
        return { ...prev, transactions: nextTxs };
      });
      setNotice({
        type: 'success',
        message: `Regras aplicadas (${updatedCount} movimentações recategorizadas; edições manuais preservadas).`,
      });
      return;
    }

    if (mode === 'authenticated' && session?.user?.id) {
      const updates = data.transactions
        .filter((tx) => !tx.categoryLocked)
        .map((tx) => {
          const nextCat = applyCategoryRules(tx.description, data.categoryRules, tx.categoryId);
          return nextCat && nextCat !== tx.categoryId ? { id: tx.id, categoryId: nextCat } : null;
        })
        .filter(Boolean);

      for (const item of updates) {
        await db.updateTransactionRecord(session.user.id, item.id, { categoryId: item.categoryId });
      }
      await loadAuthenticatedData(session.user.id);
      setNotice({
        type: 'success',
        message: `${updates.length} movimentações recategorizadas (edições manuais preservadas).`,
      });
    }
  }, [data.categoryRules, data.transactions, loadAuthenticatedData, mode, session]);

  const upsertBudget = useCallback(
    async (categoryId, monthlyLimit) => {
      const limit = Number(monthlyLimit);
      if (!categoryId || !Number.isFinite(limit) || limit <= 0) return;

      if (mode === 'demo') {
        setData((prev) => {
          const existing = prev.budgets.find((b) => b.categoryId === categoryId);
          if (existing) {
            return {
              ...prev,
              budgets: prev.budgets.map((b) =>
                b.categoryId === categoryId ? { ...b, monthlyLimit: limit } : b
              ),
            };
          }
          return {
            ...prev,
            budgets: [...prev.budgets, { id: `bud-${Date.now()}`, categoryId, monthlyLimit: limit }],
          };
        });
        return;
      }

      if (mode === 'authenticated' && session?.user?.id) {
        await db.upsertBudgetRecord(session.user.id, categoryId, limit);
        await loadAuthenticatedData(session.user.id);
      }
    },
    [loadAuthenticatedData, mode, session]
  );

  const deleteBudget = useCallback(
    async (budgetId) => {
      if (mode === 'demo') {
        setData((prev) => ({ ...prev, budgets: prev.budgets.filter((b) => b.id !== budgetId) }));
        return;
      }
      if (mode === 'authenticated' && session?.user?.id) {
        await db.deleteBudgetRecord(session.user.id, budgetId);
        setData((prev) => ({ ...prev, budgets: prev.budgets.filter((b) => b.id !== budgetId) }));
      }
    },
    [mode, session]
  );

  const updatePreferences = useCallback(
    async (partial) => {
      if (partial.theme) setTheme(partial.theme);
      if (mode === 'demo') {
        setData((prev) => ({
          ...prev,
          preferences: { ...prev.preferences, ...partial },
        }));
        return;
      }
      if (mode === 'authenticated' && session?.user?.id) {
        const nextPrefs = { ...data.preferences, ...partial };
        await db.upsertProfilePreferences(session.user.id, nextPrefs);
        setData((prev) => ({ ...prev, preferences: nextPrefs }));
      }
    },
    [data.preferences, mode, session]
  );

  const importTransactions = useCallback(
    async (accountId, items, sourceLabel = 'arquivo') => {
      if (!Array.isArray(items) || items.length === 0) return { imported: 0 };

      if (mode === 'demo') {
        const newItems = items.map((item, idx) => ({
          ...item,
          id: `tx-imp-${Date.now()}-${idx}`,
          accountId,
          description: maskSensitiveData(item.description),
          status: item.status || 'active',
        }));
        setData((prev) => ({
          ...prev,
          transactions: [...newItems, ...prev.transactions],
          auditLogs: [
            {
              id: `audit-${Date.now()}`,
              action: 'import',
              details: `Importação (${sourceLabel}): ${newItems.length} registros em modo demonstração`,
              createdAt: new Date().toISOString(),
            },
            ...prev.auditLogs,
          ],
        }));
        return { imported: newItems.length };
      }

      if (mode === 'authenticated' && session?.user?.id) {
        const result = await db.importTransactionsBatch(session.user.id, accountId, items, sourceLabel);
        await loadAuthenticatedData(session.user.id);
        return result;
      }
      return { imported: 0 };
    },
    [loadAuthenticatedData, mode, session]
  );

  const syncWithPluggy = useCallback(async () => {
    if (mode === 'demo') {
      setNotice({
        type: 'warning',
        message:
          'No modo DEMONSTRAÇÃO não há conexão real com o Meu Pluggy. Faça login com MFA ou use a importação OFX/CSV.',
      });
      return;
    }

    if (!WORKER_URL || WORKER_URL.includes('seu-worker')) {
      setNotice({
        type: 'warning',
        message:
          'URL do Cloudflare Worker (VITE_WORKER_URL) ainda não configurada. Veja docs/PENDENCIAS_MANUAIS.md.',
      });
      return;
    }

    setBusy(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (!accessToken) throw new Error('Sessão expirada.');

      const res = await fetch(`${WORKER_URL.replace(/\/$/, '')}/sync`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        const syncError = new Error(payload.error || 'Falha ao buscar movimentações no Worker.');
        syncError.code = payload.code || null;
        throw syncError;
      }

      await loadAuthenticatedData(session.user.id);
      setNotice({
        type: 'success',
        message: `Sincronização concluída: ${payload.imported ?? 0} movimentações processadas.`,
      });
    } catch (err) {
      const hint = err.code ? SYNC_ERROR_HINTS[err.code] : null;
      setNotice({
        type: 'danger',
        message: hint
          ? `${hint} (código: ${err.code})`
          : `${err.message || 'Erro ao sincronizar com o Meu Pluggy.'}${
              err.code ? ` (código: ${err.code})` : ''
            }`,
      });
    } finally {
      setBusy(false);
    }
  }, [loadAuthenticatedData, mode, session]);

  const exportCsv = useCallback(async () => {
    const categoryMap = new Map(data.categories.map((c) => [c.id, c]));
    const accountMap = new Map(data.accounts.map((a) => [a.id, a]));
    const csv = exportTransactionsToCsv(data.transactions, categoryMap, accountMap);
    if (mode === 'authenticated' && session?.user?.id) {
      await db.recordAudit(session.user.id, 'export_csv', 'Exportação CSV realizada');
    }
    return csv;
  }, [data.accounts, data.categories, data.transactions, mode, session]);

  const exportBackupJson = useCallback(async () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      version: 1,
      mode,
      preferences: data.preferences,
      accounts: data.accounts,
      categories: data.categories,
      categoryRules: data.categoryRules,
      budgets: data.budgets,
      transactions: data.transactions,
    };
    if (mode === 'authenticated' && session?.user?.id) {
      await db.recordAudit(session.user.id, 'export_json', 'Backup JSON exportado');
    }
    return JSON.stringify(payload, null, 2);
  }, [data, mode, session]);

  const restoreBackupJson = useCallback(
    async (rawJson) => {
      const parsed = JSON.parse(rawJson);
      if (!parsed || !Array.isArray(parsed.transactions) || !Array.isArray(parsed.categories)) {
        throw new Error('Arquivo de backup inválido.');
      }

      if (mode === 'demo') {
        setData((prev) => ({
          ...prev,
          preferences: parsed.preferences || prev.preferences,
          accounts: parsed.accounts || prev.accounts,
          categories: parsed.categories,
          categoryRules: parsed.categoryRules || [],
          budgets: parsed.budgets || [],
          transactions: parsed.transactions.map((t) => ({
            ...t,
            description: maskSensitiveData(t.description),
            status: t.status || 'active',
          })),
        }));
        setNotice({ type: 'success', message: 'Backup restaurado no modo demonstração.' });
        return;
      }

      if (mode === 'authenticated' && session?.user?.id) {
        await db.restoreUserBackup(session.user.id, parsed);
        await loadAuthenticatedData(session.user.id);
        setNotice({ type: 'success', message: 'Backup restaurado com sucesso.' });
      }
    },
    [loadAuthenticatedData, mode, session]
  );

  const deleteAllFinancialData = useCallback(async () => {
    if (mode === 'demo') {
      setData((prev) => ({
        ...prev,
        transactions: [],
        budgets: [],
        categoryRules: [],
      }));
      setNotice({ type: 'success', message: 'Dados da demonstração apagados.' });
      return;
    }

    if (mode === 'authenticated' && session?.user?.id) {
      await db.deleteAllUserFinancialData(session.user.id);
      await loadAuthenticatedData(session.user.id);
      setNotice({
        type: 'success',
        message: 'Todos os seus dados financeiros foram removidos do banco.',
      });
    }
  }, [loadAuthenticatedData, mode, session]);

  const value = useMemo(
    () => ({
      mode,
      session,
      aalInfo,
      data,
      theme,
      busy,
      notice,
      supabasePaused,
      dataError,
      isSupabaseConfigured,
      setNotice,
      toggleTheme,
      enterDemoMode,
      exitDemoMode,
      signOut,
      evaluateSessionSecurity,
      reloadData,
      updateTransaction,
      addCategory,
      updateCategory,
      deleteCategory,
      addCategoryRule,
      deleteCategoryRule,
      applyRulesToExisting,
      upsertBudget,
      deleteBudget,
      updatePreferences,
      importTransactions,
      syncWithPluggy,
      exportCsv,
      exportBackupJson,
      restoreBackupJson,
      deleteAllFinancialData,
    }),
    [
      aalInfo,
      addCategory,
      addCategoryRule,
      applyRulesToExisting,
      busy,
      data,
      dataError,
      deleteAllFinancialData,
      deleteBudget,
      deleteCategory,
      deleteCategoryRule,
      enterDemoMode,
      evaluateSessionSecurity,
      exitDemoMode,
      exportBackupJson,
      exportCsv,
      importTransactions,
      mode,
      notice,
      reloadData,
      restoreBackupJson,
      session,
      signOut,
      supabasePaused,
      syncWithPluggy,
      theme,
      toggleTheme,
      updateCategory,
      updatePreferences,
      updateTransaction,
      upsertBudget,
    ]
  );

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance deve ser usado dentro de FinanceProvider');
  return ctx;
}
