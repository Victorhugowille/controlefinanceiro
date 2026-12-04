/**
 * Minimização LGPD e normalização de transações vindas do Meu Pluggy.
 * Nunca armazena o payload bruto retornado pela API bancária.
 */

export function maskSensitiveData(text) {
  if (!text || typeof text !== 'string') return '';

  let result = text;

  result = result.replace(
    /\b([a-zA-Z0-9._%+-])[a-zA-Z0-9._%+-]*@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g,
    (_, first, domain) => `${first}***@${domain}`
  );

  result = result.replace(
    /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
    '***-chave-pix-***'
  );

  result = result.replace(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, '**.***.***/****-**');
  result = result.replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '***.***.***-**');
  result = result.replace(/(?:\+55\s?)?(?:\(?\d{2}\)?\s?)9\d{4}[-\s]?\d{4}\b/g, '(**) 9****-****');
  result = result.replace(
    /\b(CPF|CNPJ|PIX|DOC)\s*[:#-]?\s*\d{11,14}\b/gi,
    (_, label) => `${label} ***`
  );

  return result.trim();
}

export function applyCategoryRules(description, rules, fallbackCategoryId = null) {
  if (!description || !Array.isArray(rules)) return fallbackCategoryId;
  const normalized = description.toLowerCase();
  const sorted = [...rules].sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100));

  for (const rule of sorted) {
    if (rule.enabled === false) continue;
    const pattern = String(rule.pattern || '').trim().toLowerCase();
    if (!pattern) continue;
    if (normalized.includes(pattern)) {
      return rule.category_id || rule.categoryId || fallbackCategoryId;
    }
  }
  return fallbackCategoryId;
}

export function normalizePluggyAccount(rawAccount) {
  return {
    external_id: String(rawAccount.id),
    name: String(rawAccount.name || rawAccount.marketingName || 'Conta Sicredi').slice(0, 120),
    institution: String(rawAccount.bankData?.institutionName || 'Sicredi').slice(0, 80),
    source: 'pluggy',
    accountType: rawAccount.type === 'CREDIT' ? 'CREDIT' : 'BANK',
  };
}

/**
 * Normaliza transação Pluggy:
 * - Em contas BANK: positivo = entrada, negativo = saída.
 * - Em contas CREDIT: Pluggy envia compras positivas e pagamentos negativos,
 *   então invertemos o sinal para manter consistência de fluxo de caixa no painel.
 */
export function normalizePluggyTransaction(rawTx, accountMapEntry, rules = [], defaultCatIds = {}) {
  const rawAmount = Number(rawTx.amountInAccountCurrency ?? rawTx.amount ?? 0);
  const isCreditCard = accountMapEntry?.accountType === 'CREDIT';
  const normalizedAmount = Math.round(((isCreditCard ? -rawAmount : rawAmount) + Number.EPSILON) * 100) / 100;

  const rawDescription = rawTx.description || rawTx.descriptionRaw || 'Movimentação bancária';
  const description = maskSensitiveData(String(rawDescription)).slice(0, 240);

  const isTransferHint = /transfer|pagamento de fatura|entre contas/i.test(description);
  const type = isTransferHint ? 'transfer' : normalizedAmount >= 0 ? 'income' : 'expense';
  const scope = isTransferHint ? 'transferencia' : 'empresa';

  const isoDate = String(rawTx.date || '').slice(0, 10);
  const fallbackCategoryId =
    type === 'income' ? defaultCatIds.income || null : defaultCatIds.expense || null;

  return {
    account_id: accountMapEntry.dbId,
    external_id: String(rawTx.id),
    source: 'pluggy',
    description,
    amount: normalizedAmount,
    transaction_date: isoDate,
    type,
    scope,
    category_id: applyCategoryRules(description, rules, fallbackCategoryId),
  };
}
