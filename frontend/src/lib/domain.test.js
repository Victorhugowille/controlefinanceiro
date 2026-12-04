import { describe, expect, it } from 'vitest';
import {
  applyCategoryRules,
  computeBudgetProgress,
  computeCategoryBreakdown,
  computeMeiSummary,
  computeMonthlySeries,
  computePercentageDelta,
  filterTransactionsByPeriod,
  summarizeTransactions,
} from './finance.js';
import { exportTransactionsToCsv, maskSensitiveData, sanitizeCsvCell } from './lgpd.js';
import {
  classifyImportedTransactions,
  parseCsvText,
  parseOfxText,
  validateImportFile,
} from './importers.js';

describe('finance.js', () => {
  const categories = [
    { id: 'c1', name: 'Mercado', type: 'expense', color: '#10b981' },
    { id: 'c2', name: 'Serviços MEI', type: 'income', color: '#059669' },
  ];

  const sampleTxs = [
    {
      id: '1',
      transactionDate: '2026-12-01',
      amount: 5000,
      type: 'income',
      scope: 'empresa',
      categoryId: 'c2',
    },
    {
      id: '2',
      transactionDate: '2026-12-02',
      amount: -600,
      type: 'expense',
      scope: 'pessoal',
      categoryId: 'c1',
    },
    {
      id: '3',
      transactionDate: '2026-12-03',
      amount: -1000,
      type: 'transfer',
      scope: 'transferencia',
      categoryId: 'c1',
    },
  ];

  it('exclui transferências internas de receitas, despesas e MEI', () => {
    const summary = summarizeTransactions(sampleTxs);
    expect(summary.income).toBe(5000);
    expect(summary.expense).toBe(600);
    expect(summary.netBalance).toBe(4400);
    expect(summary.transferTotal).toBe(1000);
    expect(summary.transactionCount).toBe(3);

    const mei = computeMeiSummary(sampleTxs, 2026, 81000);
    expect(mei.revenueEmpresa).toBe(5000);
    expect(mei.expensePessoal).toBe(600);
    expect(mei.transferTotal).toBe(1000);
    expect(mei.remainingLimit).toBe(76000);
  });

  it('calcula séries mensais, rosca por categoria, delta e orçamento', () => {
    const series = computeMonthlySeries(sampleTxs, 2, '2026-12');
    expect(series).toHaveLength(2);
    expect(series[1].entradas).toBe(5000);
    expect(series[1].saidas).toBe(600);

    const breakdown = computeCategoryBreakdown(sampleTxs, categories, 'expense');
    expect(breakdown).toEqual([{ id: 'c1', name: 'Mercado', color: '#10b981', value: 600 }]);

    const budgets = computeBudgetProgress(
      sampleTxs,
      [{ id: 'b1', categoryId: 'c1', monthlyLimit: 700 }],
      categories,
      '2026-12'
    );
    expect(budgets[0].status).toBe('warning');
    expect(budgets[0].spent).toBe(600);

    expect(computePercentageDelta(120, 100)).toBe(20);
    expect(filterTransactionsByPeriod(sampleTxs, { mode: 'month', month: '2026-12' })).toHaveLength(
      3
    );
  });

  it('aplica regras automáticas respeitando prioridade', () => {
    const rules = [
      { id: 'r2', pattern: 'mercado', categoryId: 'c1', priority: 10 },
      { id: 'r1', pattern: 'supermercado', categoryId: 'c-esp', priority: 1 },
    ];
    expect(applyCategoryRules('Compra Supermercado Central', rules, 'fallback')).toBe('c-esp');
    expect(applyCategoryRules('Outro gasto', rules, 'fallback')).toBe('fallback');
  });

  it('ignora removidas na origem nos totais, gráficos, orçamento e MEI', () => {
    const txs = [
      {
        id: 'a1',
        transactionDate: '2026-12-01',
        amount: 1000,
        type: 'income',
        scope: 'empresa',
        categoryId: 'c2',
        status: 'active',
      },
      {
        id: 'a2',
        transactionDate: '2026-12-02',
        amount: -200,
        type: 'expense',
        scope: 'pessoal',
        categoryId: 'c1',
        status: 'needs_review',
      },
      {
        id: 'a3',
        transactionDate: '2026-12-03',
        amount: -999,
        type: 'expense',
        scope: 'pessoal',
        categoryId: 'c1',
        status: 'removed_at_origin',
      },
    ];

    const summary = summarizeTransactions(txs);
    expect(summary).toMatchObject({
      income: 1000,
      expense: 200,
      netBalance: 800,
      transactionCount: 2,
      removedCount: 1,
    });

    expect(computeMonthlySeries(txs, 1, '2026-12')[0].saidas).toBe(200);
    expect(computeCategoryBreakdown(txs, categories, 'expense')).toEqual([
      { id: 'c1', name: 'Mercado', color: '#10b981', value: 200 },
    ]);

    const budget = computeBudgetProgress(
      txs,
      [{ id: 'b1', categoryId: 'c1', monthlyLimit: 1000 }],
      categories,
      '2026-12'
    )[0];
    expect(budget.spent).toBe(200);

    const mei = computeMeiSummary(txs, 2026, 81000);
    expect(mei.revenueEmpresa).toBe(1000);
    expect(mei.expensePessoal).toBe(200);
  });
});

describe('lgpd.js', () => {
  it('mascara CPF, CNPJ, e-mail, telefone e chave EVP em descrições', () => {
    const raw =
      'PIX João 123.456.789-00 Empresa 12.345.678/0001-99 joao@empresa.com +55 41 99999-1234 550e8400-e29b-41d4-a716-446655440000';
    const masked = maskSensitiveData(raw);
    expect(masked).not.toContain('123.456.789-00');
    expect(masked).not.toContain('12.345.678/0001-99');
    expect(masked).not.toContain('joao@empresa.com');
    expect(masked).not.toContain('99999-1234');
    expect(masked).not.toContain('550e8400-e29b-41d4-a716-446655440000');
  });

  it('protege exportação CSV contra formula injection', () => {
    expect(sanitizeCsvCell('=CMD()')).toBe(`"'=CMD()"`);
    expect(sanitizeCsvCell(' +SUM(A1)')).toBe(`"' +SUM(A1)"`);
    expect(sanitizeCsvCell('-100')).toBe(`"'-100"`);
    expect(sanitizeCsvCell('@alert')).toBe(`"'@alert"`);

    const csv = exportTransactionsToCsv(
      [
        {
          transactionDate: '2026-12-01',
          description: '=HYPERLINK("http://evil")',
          categoryId: 'c1',
          type: 'expense',
          scope: 'pessoal',
          accountId: 'a1',
          amount: -50,
          source: 'manual',
        },
      ],
      new Map([['c1', { name: 'Outros' }]]),
      new Map([['a1', { name: 'Sicredi' }]])
    );
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
  });
});

describe('importers.js', () => {
  it('valida tamanho máximo e extensão de arquivo', () => {
    expect(validateImportFile({ name: 'extrato.ofx', size: 1024 }).valid).toBe(true);
    expect(validateImportFile({ name: 'malware.exe', size: 100 }).valid).toBe(false);
    expect(validateImportFile({ name: 'grande.csv', size: 3 * 1024 * 1024 }).valid).toBe(false);
  });

  it('faz parse de OFX SGML e mascara dados pessoais', () => {
    const ofx = `
OFXHEADER:100
<OFX>
<BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKACCTFROM><ACCTID>12345-6</ACCTID></BANKACCTFROM>
<BANKTRANLIST>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261202120000[-3:BRT]
<TRNAMT>3500.00
<FITID>FIT-001
<MEMO>PIX CLIENTE 123.456.789-00
</STMTTRN>
</BANKTRANLIST>
</STMTRS></STMTTRNRS></BANKMSGSRSV1>
</OFX>`;
    const txs = parseOfxText(ofx);
    expect(txs).toHaveLength(1);
    expect(txs[0].externalId).toBe('FIT-001');
    expect(txs[0].amount).toBe(3500);
    expect(txs[0].transactionDate).toBe('2026-12-02');
    expect(txs[0].description).not.toContain('123.456.789-00');
  });

  it('faz parse de CSV brasileiro com ponto e vírgula e deduplica', () => {
    const csv = 'Data;Descrição;Valor\n02/12/2026;Supermercado;-123,45\n03/12/2026;Cliente;2.500,00';
    const parsed = parseCsvText(csv);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].amount).toBe(-123.45);
    expect(parsed[1].amount).toBe(2500);

    const existing = [
      {
        accountId: 'acc-1',
        source: 'pluggy',
        externalId: 'p-1',
        transactionDate: '2026-12-02',
        amount: -123.45,
        description: 'Supermercado',
      },
      {
        accountId: 'acc-1',
        source: 'csv',
        externalId: parsed[1].externalId,
        transactionDate: '2026-12-03',
        amount: 2500,
        description: 'Cliente',
      },
    ];

    const classified = classifyImportedTransactions(parsed, existing, 'acc-1');
    expect(classified[0].importStatus).toBe('possible_duplicate');
    expect(classified[1].importStatus).toBe('exact');
  });

  it('permite reimportar transação removida na origem e sinaliza duplicidade com outra origem', () => {
    const csv = 'Data;Descrição;Valor\n03/12/2026;Cliente;2.500,00';
    const parsed = parseCsvText(csv);

    const removedExact = [
      {
        accountId: 'acc-1',
        source: 'csv',
        externalId: parsed[0].externalId,
        transactionDate: '2026-12-03',
        amount: 2500,
        description: 'Cliente',
        status: 'removed_at_origin',
      },
    ];
    expect(classifyImportedTransactions(parsed, removedExact, 'acc-1')[0].importStatus).toBe('new');

    const sameSourceNewId = [
      {
        accountId: 'acc-1',
        source: 'csv',
        externalId: 'outro-id',
        transactionDate: '2026-12-03',
        amount: 2500,
        description: 'Cliente',
        status: 'active',
      },
    ];
    expect(classifyImportedTransactions(parsed, sameSourceNewId, 'acc-1')[0].importStatus).toBe(
      'possible_duplicate'
    );
  });
});
