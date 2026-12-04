import { getMonthKey, getMonthLabel } from './formatters.js';

/**
 * Determina se uma transação é transferência interna (nunca conta como receita nem despesa).
 */
export function isInternalTransfer(tx) {
  return tx?.scope === 'transferencia' || tx?.type === 'transfer';
}

/**
 * Transações removidas na origem não entram em totais, gráficos, orçamento ou MEI.
 * Elas continuam visíveis em Movimentações para auditoria, mas não são apagadas sozinhas.
 */
export function isActiveTransaction(tx) {
  return tx?.status !== 'removed_at_origin';
}

export function needsReview(tx) {
  return tx?.status === 'needs_review';
}

export function filterTransactionsByPeriod(transactions, { mode = 'month', month, year, startDate, endDate }) {
  return transactions.filter((tx) => {
    const date = tx.transactionDate;
    if (!date) return false;
    if (mode === 'month' && month) {
      return date.startsWith(month);
    }
    if (mode === 'year' && year) {
      return date.startsWith(String(year));
    }
    if (mode === 'custom') {
      if (startDate && date < startDate) return false;
      if (endDate && date > endDate) return false;
      return true;
    }
    return true;
  });
}

export function getPreviousMonthKey(monthKey) {
  if (!/^\d{4}-\d{2}$/.test(monthKey || '')) return '';
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 2, 1));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function summarizeTransactions(transactions) {
  let income = 0;
  let expense = 0;
  let transferTotal = 0;
  let countedCount = 0;
  let activeCount = 0;
  let removedCount = 0;

  for (const tx of transactions) {
    if (!isActiveTransaction(tx)) {
      removedCount += 1;
      continue;
    }
    activeCount += 1;
    const amt = Math.abs(Number(tx.amount) || 0);
    if (isInternalTransfer(tx)) {
      transferTotal += amt;
      continue;
    }
    countedCount += 1;
    if (tx.type === 'income' || Number(tx.amount) > 0) {
      income += amt;
    } else {
      expense += amt;
    }
  }

  return {
    income: round2(income),
    expense: round2(expense),
    netBalance: round2(income - expense),
    transferTotal: round2(transferTotal),
    transactionCount: activeCount,
    countedCount,
    removedCount,
  };
}

export function computePercentageDelta(current, previous) {
  if (!previous) {
    return current === 0 ? 0 : null;
  }
  return round2(((current - previous) / Math.abs(previous)) * 100);
}

export function computeMonthlySeries(transactions, monthsBack = 6, referenceMonth) {
  const monthSet = new Set();
  if (referenceMonth && /^\d{4}-\d{2}$/.test(referenceMonth)) {
    let cursor = referenceMonth;
    for (let i = 0; i < monthsBack; i += 1) {
      monthSet.add(cursor);
      cursor = getPreviousMonthKey(cursor);
    }
  } else {
    for (const tx of transactions) {
      const mk = getMonthKey(tx.transactionDate);
      if (mk) monthSet.add(mk);
    }
  }

  const orderedMonths = Array.from(monthSet).sort();
  const grouped = new Map(
    orderedMonths.map((mk) => [mk, { monthKey: mk, label: getMonthLabel(mk), entradas: 0, saidas: 0 }])
  );

  for (const tx of transactions) {
    if (!isActiveTransaction(tx)) continue;
    if (isInternalTransfer(tx)) continue;
    const mk = getMonthKey(tx.transactionDate);
    const bucket = grouped.get(mk);
    if (!bucket) continue;
    const amt = Math.abs(Number(tx.amount) || 0);
    if (tx.type === 'income' || Number(tx.amount) > 0) {
      bucket.entradas = round2(bucket.entradas + amt);
    } else {
      bucket.saidas = round2(bucket.saidas + amt);
    }
  }

  return Array.from(grouped.values());
}

export function computeCategoryBreakdown(transactions, categories, targetType = 'expense') {
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const totals = new Map();

  for (const tx of transactions) {
    if (!isActiveTransaction(tx)) continue;
    if (isInternalTransfer(tx)) continue;
    const isIncome = tx.type === 'income' || Number(tx.amount) > 0;
    if (targetType === 'expense' && isIncome) continue;
    if (targetType === 'income' && !isIncome) continue;

    const cat = categoryMap.get(tx.categoryId) || {
      id: 'sem-categoria',
      name: 'Sem categoria',
      color: '#64748b',
    };
    const prev = totals.get(cat.id) || { id: cat.id, name: cat.name, color: cat.color, value: 0 };
    prev.value = round2(prev.value + Math.abs(Number(tx.amount) || 0));
    totals.set(cat.id, prev);
  }

  return Array.from(totals.values()).sort((a, b) => b.value - a.value);
}

export function computeBudgetProgress(transactions, budgets, categories, monthKey) {
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const monthTxs = transactions.filter(
    (tx) =>
      isActiveTransaction(tx) &&
      !isInternalTransfer(tx) &&
      tx.type === 'expense' &&
      getMonthKey(tx.transactionDate) === monthKey
  );

  return budgets
    .map((budget) => {
      const limit = Number(budget.monthlyLimit) || 0;
      const spent = monthTxs
        .filter((tx) => tx.categoryId === budget.categoryId)
        .reduce((acc, tx) => acc + Math.abs(Number(tx.amount) || 0), 0);

      const category = categoryMap.get(budget.categoryId);
      const percentage = limit > 0 ? round2((spent / limit) * 100) : 0;
      const status = percentage >= 100 ? 'exceeded' : percentage >= 80 ? 'warning' : 'ok';

      return {
        ...budget,
        categoryName: category?.name || 'Categoria',
        categoryColor: category?.color || '#0b7a50',
        spent: round2(spent),
        remaining: round2(limit - spent),
        percentage,
        status,
      };
    })
    .sort((a, b) => b.percentage - a.percentage);
}

export function computeMeiSummary(transactions, year, annualLimit) {
  const limit = Number(annualLimit) > 0 ? Number(annualLimit) : 0;
  const yearPrefix = String(year);
  let revenueEmpresa = 0;
  let expenseEmpresa = 0;
  let revenuePessoal = 0;
  let expensePessoal = 0;
  let transferTotal = 0;

  for (const tx of transactions) {
    if (!tx.transactionDate?.startsWith(yearPrefix)) continue;
    if (!isActiveTransaction(tx)) continue;
    const amt = Math.abs(Number(tx.amount) || 0);
    if (isInternalTransfer(tx)) {
      transferTotal += amt;
      continue;
    }
    const isIncome = tx.type === 'income' || Number(tx.amount) > 0;
    if (tx.scope === 'empresa') {
      if (isIncome) revenueEmpresa += amt;
      else expenseEmpresa += amt;
    } else {
      if (isIncome) revenuePessoal += amt;
      else expensePessoal += amt;
    }
  }

  const percentage = limit > 0 ? round2((revenueEmpresa / limit) * 100) : 0;
  const status = percentage >= 100 ? 'exceeded' : percentage >= 80 ? 'warning' : 'ok';

  return {
    year: Number(year),
    annualLimit: round2(limit),
    revenueEmpresa: round2(revenueEmpresa),
    expenseEmpresa: round2(expenseEmpresa),
    netEmpresa: round2(revenueEmpresa - expenseEmpresa),
    revenuePessoal: round2(revenuePessoal),
    expensePessoal: round2(expensePessoal),
    transferTotal: round2(transferTotal),
    remainingLimit: round2(Math.max(0, limit - revenueEmpresa)),
    percentage,
    status,
  };
}

export function applyCategoryRules(description, rules, fallbackCategoryId = null) {
  if (!description || !Array.isArray(rules)) return fallbackCategoryId;
  const normalized = description.toLowerCase();
  const sortedRules = [...rules].sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100));

  for (const rule of sortedRules) {
    if (rule.enabled === false) continue;
    const pattern = String(rule.pattern || '').trim().toLowerCase();
    if (!pattern) continue;
    if (normalized.includes(pattern)) {
      return rule.categoryId;
    }
  }

  return fallbackCategoryId;
}

export function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}
