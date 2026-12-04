/**
 * Funções de minimização e proteção de dados (LGPD) e segurança de exportação.
 */

const FORMULA_PREFIX_RE = /^[\s\u00A0]*[=+\-@\t\r]/;

/**
 * Mascara CPF, CNPJ e chaves Pix (e-mail, telefone +55, chave aleatória EVP)
 * em descrições bancárias antes de persistir ou exibir.
 */
export function maskSensitiveData(text) {
  if (!text || typeof text !== 'string') return '';

  let result = text;

  // 1. E-mails (chaves Pix)
  result = result.replace(
    /\b([a-zA-Z0-9._%+-])[a-zA-Z0-9._%+-]*@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g,
    (_, first, domain) => `${first}***@${domain}`
  );

  // 2. Chaves aleatórias Pix (UUID v4)
  result = result.replace(
    /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
    '***-chave-pix-***'
  );

  // 3. CNPJ formatado (00.000.000/0000-00)
  result = result.replace(
    /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g,
    '**.***.***/****-**'
  );

  // 4. CPF formatado (000.000.000-00)
  result = result.replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '***.***.***-**');

  // 5. Telefone formato +55 (XX) 9XXXX-XXXX ou +55XXXXXXXXXXX
  result = result.replace(
    /(?:\+55\s?)?(?:\(?\d{2}\)?\s?)9\d{4}[-\s]?\d{4}\b/g,
    '(**) 9****-****'
  );

  // 6. CPF/CNPJ não formatado quando acompanhado de rótulo explícito (Pix/CPF/CNPJ/DOC)
  result = result.replace(
    /\b(CPF|CNPJ|PIX|DOC)\s*[:#-]?\s*\d{11,14}\b/gi,
    (_, label) => `${label} ***`
  );

  return result.trim();
}

/**
 * Protege células CSV contra formula injection (Excel/LibreOffice/Sheets).
 */
export function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return '""';
  let str = String(value);
  if (FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function exportTransactionsToCsv(transactions, categoryMap, accountMap) {
  const headers = ['Data', 'Descrição', 'Categoria', 'Tipo', 'Enquadramento', 'Conta', 'Valor (BRL)', 'Origem'];
  const lines = [headers.map(sanitizeCsvCell).join(';')];

  for (const tx of transactions) {
    const categoryName = categoryMap.get(tx.categoryId)?.name || 'Sem categoria';
    const accountName = accountMap.get(tx.accountId)?.name || 'Conta';
    const typeLabel =
      tx.type === 'income' ? 'Entrada' : tx.type === 'transfer' ? 'Transferência' : 'Saída';
    const row = [
      tx.transactionDate,
      maskSensitiveData(tx.description),
      categoryName,
      typeLabel,
      tx.scope || 'pessoal',
      accountName,
      Number(tx.amount).toFixed(2).replace('.', ','),
      tx.source || 'manual',
    ];
    lines.push(row.map(sanitizeCsvCell).join(';'));
  }

  return '\uFEFF' + lines.join('\r\n');
}
