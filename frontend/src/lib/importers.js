import { maskSensitiveData } from './lgpd.js';
import { applyCategoryRules, round2 } from './finance.js';

export const MAX_IMPORT_FILE_BYTES = 2 * 1024 * 1024; // 2 MB

export function validateImportFile(file) {
  if (!file) {
    return { valid: false, error: 'Nenhum arquivo selecionado.' };
  }
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    return {
      valid: false,
      error: 'Arquivo excede o limite de 2 MB para importação segura.',
    };
  }
  const lower = (file.name || '').toLowerCase();
  if (!lower.endsWith('.ofx') && !lower.endsWith('.csv')) {
    return {
      valid: false,
      error: 'Formato inválido. Envie apenas extratos .ofx ou .csv.',
    };
  }
  return { valid: true, error: null };
}

function parseOfxDate(raw) {
  if (!raw) return null;
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length < 8) return null;
  const y = digits.slice(0, 4);
  const m = digits.slice(4, 6);
  const d = digits.slice(6, 8);
  return `${y}-${m}-${d}`;
}

function extractOfxTag(block, tagName) {
  const xmlRe = new RegExp(`<${tagName}>([\\s\\S]*?)</${tagName}>`, 'i');
  const xmlMatch = xmlRe.exec(block);
  if (xmlMatch) return xmlMatch[1].trim();

  const sgmlRe = new RegExp(`<${tagName}>([^<\\r\\n]+)`, 'i');
  const sgmlMatch = sgmlRe.exec(block);
  return sgmlMatch ? sgmlMatch[1].trim() : '';
}

function hashFallbackId(date, amount, description) {
  const input = `${date}|${Number(amount).toFixed(2)}|${description.toLowerCase().trim()}`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `h-${(hash >>> 0).toString(16)}`;
}

export function parseOfxText(text, options = {}) {
  if (!text || typeof text !== 'string' || !/<OFX>/i.test(text)) {
    throw new Error('Conteúdo OFX inválido ou cabeçalho <OFX> ausente.');
  }

  const acctId = extractOfxTag(text, 'ACCTID') || options.accountId || 'ofx-account';
  const blocks = [];
  const trnRe = /<STMTTRN>([\s\S]*?)(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>)/gi;
  let match;
  while ((match = trnRe.exec(text)) !== null) {
    blocks.push(match[1]);
  }

  if (blocks.length === 0) {
    throw new Error('Nenhuma movimentação (<STMTTRN>) encontrada no arquivo OFX.');
  }

  const rules = options.rules || [];
  const defaultExpenseCategoryId = options.defaultExpenseCategoryId || null;
  const defaultIncomeCategoryId = options.defaultIncomeCategoryId || null;
  const parsed = [];

  for (const block of blocks) {
    const rawDate = extractOfxTag(block, 'DTPOSTED');
    const transactionDate = parseOfxDate(rawDate);
    const rawAmount = extractOfxTag(block, 'TRNAMT').replace(',', '.');
    const amountNum = round2(Number(rawAmount));
    if (!transactionDate || !Number.isFinite(amountNum) || amountNum === 0) {
      continue;
    }

    const memo = extractOfxTag(block, 'MEMO');
    const name = extractOfxTag(block, 'NAME');
    const rawDesc = [name, memo].filter(Boolean).join(' - ') || 'Movimentação OFX';
    const description = maskSensitiveData(rawDesc);

    const fitid = extractOfxTag(block, 'FITID');
    const externalId = fitid || hashFallbackId(transactionDate, amountNum, description);
    const type = amountNum > 0 ? 'income' : 'expense';
    const isTransferHint = /transfer|pix\s+mesma\s+titularidade/i.test(description);

    parsed.push({
      externalId,
      source: 'ofx',
      accountRef: acctId,
      transactionDate,
      description,
      amount: amountNum,
      type: isTransferHint ? 'transfer' : type,
      scope: isTransferHint ? 'transferencia' : 'empresa',
      categoryId: applyCategoryRules(
        description,
        rules,
        type === 'income' ? defaultIncomeCategoryId : defaultExpenseCategoryId
      ),
      categoryLocked: false,
    });
  }

  return parsed;
}

function splitCsvLine(line, delimiter) {
  const cells = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseFlexibleDate(raw) {
  const val = String(raw || '').trim();
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(val);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(val);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  return null;
}

function parseFlexibleAmount(raw) {
  if (typeof raw === 'number') return round2(raw);
  let str = String(raw || '')
    .replace(/[R$\s]/g, '')
    .trim();
  if (!str) return NaN;

  // Formato brasileiro: 1.234,56 ou -123,45
  if (/^-?\d{1,3}(\.\d{3})*,\d{1,2}$/.test(str) || /^-?\d+,\d{1,2}$/.test(str)) {
    str = str.replace(/\./g, '').replace(',', '.');
  } else {
    str = str.replace(/,/g, '');
  }
  return round2(Number(str));
}

export function parseCsvText(text, options = {}) {
  if (!text || typeof text !== 'string') {
    throw new Error('Arquivo CSV vazio.');
  }

  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error('O CSV deve conter cabeçalho e ao menos uma linha de transação.');
  }

  const headerLine = lines[0];
  const delimiter =
    (headerLine.match(/;/g) || []).length >= (headerLine.match(/,/g) || []).length ? ';' : ',';
  const headers = splitCsvLine(headerLine, delimiter).map((h) =>
    h
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
  );

  const dateIdx = headers.findIndex((h) => h.includes('data') || h === 'date');
  const descIdx = headers.findIndex(
    (h) => h.includes('descr') || h.includes('historic') || h.includes('memo') || h === 'nome'
  );
  const amountIdx = headers.findIndex(
    (h) => h.includes('valor') || h.includes('amount') || h.includes('quantia')
  );
  const idIdx = headers.findIndex((h) => h === 'id' || h === 'fitid' || h.includes('identificador'));

  if (dateIdx === -1 || descIdx === -1 || amountIdx === -1) {
    throw new Error(
      'Cabeçalho CSV não reconhecido. Inclua colunas de Data, Descrição e Valor.'
    );
  }

  const rules = options.rules || [];
  const defaultExpenseCategoryId = options.defaultExpenseCategoryId || null;
  const defaultIncomeCategoryId = options.defaultIncomeCategoryId || null;
  const parsed = [];
  const seenOccurrence = new Map();

  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i], delimiter);
    const transactionDate = parseFlexibleDate(cols[dateIdx]);
    const amountNum = parseFlexibleAmount(cols[amountIdx]);
    const rawDesc = cols[descIdx] || 'Movimentação CSV';
    if (!transactionDate || !Number.isFinite(amountNum) || amountNum === 0) {
      continue;
    }

    const description = maskSensitiveData(rawDesc);
    const baseKey = `${transactionDate}|${amountNum.toFixed(2)}|${description}`;
    const occ = (seenOccurrence.get(baseKey) || 0) + 1;
    seenOccurrence.set(baseKey, occ);

    const externalId =
      idIdx !== -1 && cols[idIdx]
        ? cols[idIdx]
        : `${hashFallbackId(transactionDate, amountNum, description)}-${occ}`;

    const type = amountNum > 0 ? 'income' : 'expense';
    parsed.push({
      externalId,
      source: 'csv',
      accountRef: options.accountId || 'csv-account',
      transactionDate,
      description,
      amount: amountNum,
      type,
      scope: 'empresa',
      categoryId: applyCategoryRules(
        description,
        rules,
        type === 'income' ? defaultIncomeCategoryId : defaultExpenseCategoryId
      ),
      categoryLocked: false,
    });
  }

  if (parsed.length === 0) {
    throw new Error('Nenhuma movimentação válida encontrada nas linhas do CSV.');
  }

  return parsed;
}

/**
 * Classifica transações importadas comparando com registros existentes:
 * - 'exact': mesmo externalId + source + accountId (ignorar automaticamente)
 * - 'possible_duplicate': outra origem na mesma data/valor ou mesmo externalId
 *   alterado com mesma descrição (ex.: renovação do itemId no Pluggy);
 *   sinalizada para revisão manual, sem apagar sozinho.
 * - 'new': pronta para importar
 * Transações removidas na origem não bloqueiam uma nova importação.
 */
export function classifyImportedTransactions(incoming, existingTransactions, targetAccountId) {
  const activeExisting = existingTransactions.filter(
    (tx) => tx.accountId === targetAccountId && tx.status !== 'removed_at_origin'
  );

  const exactSet = new Set(
    activeExisting.map((tx) => `${tx.source}:${tx.externalId}`)
  );

  const duplicateIndex = new Map();
  for (const tx of activeExisting) {
    const key = `${tx.transactionDate}|${Number(tx.amount).toFixed(2)}`;
    if (!duplicateIndex.has(key)) duplicateIndex.set(key, []);
    duplicateIndex.get(key).push(tx);
  }

  return incoming.map((item) => {
    const exactKey = `${item.source}:${item.externalId}`;
    if (exactSet.has(exactKey)) {
      return { ...item, importStatus: 'exact', selected: false, conflictWith: null };
    }

    const crossKey = `${item.transactionDate}|${Number(item.amount).toFixed(2)}`;
    const candidates = duplicateIndex.get(crossKey) || [];
    const duplicateMatch = candidates.find(
      (c) =>
        c.source !== item.source ||
        (c.externalId !== item.externalId &&
          String(c.description || '').toLowerCase() ===
            String(item.description || '').toLowerCase())
    );
    if (duplicateMatch) {
      return {
        ...item,
        importStatus: 'possible_duplicate',
        selected: false,
        conflictWith: duplicateMatch,
      };
    }

    return { ...item, importStatus: 'new', selected: true, conflictWith: null };
  });
}
