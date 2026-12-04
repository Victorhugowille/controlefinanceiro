import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, Hash, Scale } from 'lucide-react';
import AppShell from '../components/AppShell.jsx';
import { CategoryDonutChart, MonthlyCashflowChart } from '../components/Charts.jsx';
import { useFinance } from '../context/FinanceContext.jsx';
import {
  computeCategoryBreakdown,
  computeMonthlySeries,
  computePercentageDelta,
  filterTransactionsByPeriod,
  getPreviousMonthKey,
  isActiveTransaction,
  summarizeTransactions,
} from '../lib/finance.js';
import { formatCurrencyBRL, formatDateBR, getMonthKey } from '../lib/formatters.js';

export default function DashboardPage() {
  const { data } = useFinance();
  const { transactions, categories, accounts } = data;

  const availableMonths = useMemo(() => {
    const set = new Set(transactions.map((t) => getMonthKey(t.transactionDate)).filter(Boolean));
    const list = Array.from(set).sort().reverse();
    return list.length > 0 ? list : ['2026-12'];
  }, [transactions]);

  const availableYears = useMemo(() => {
    const set = new Set(transactions.map((t) => t.transactionDate?.slice(0, 4)).filter(Boolean));
    const list = Array.from(set).sort().reverse();
    return list.length > 0 ? list : ['2026'];
  }, [transactions]);

  const [periodMode, setPeriodMode] = useState('month'); // 'month' | 'year' | 'custom'
  const [selectedMonth, setSelectedMonth] = useState(() => availableMonths[0]);
  const [selectedYear, setSelectedYear] = useState(() => availableYears[0]);
  const [startDate, setStartDate] = useState('2026-07-01');
  const [endDate, setEndDate] = useState('2026-12-31');

  const activeMonth = availableMonths.includes(selectedMonth) ? selectedMonth : availableMonths[0];
  const activeYear = availableYears.includes(selectedYear) ? selectedYear : availableYears[0];

  const filteredTransactions = useMemo(
    () =>
      filterTransactionsByPeriod(transactions, {
        mode: periodMode,
        month: activeMonth,
        year: activeYear,
        startDate,
        endDate,
      }),
    [activeMonth, activeYear, endDate, periodMode, startDate, transactions]
  );

  const summary = useMemo(() => summarizeTransactions(filteredTransactions), [filteredTransactions]);

  const visibleTransactions = useMemo(
    () => filteredTransactions.filter(isActiveTransaction),
    [filteredTransactions]
  );

  const previousSummary = useMemo(() => {
    if (periodMode !== 'month') return null;
    const prevKey = getPreviousMonthKey(activeMonth);
    const prevTxs = filterTransactionsByPeriod(transactions, { mode: 'month', month: prevKey });
    return summarizeTransactions(prevTxs);
  }, [activeMonth, periodMode, transactions]);

  const monthlySeries = useMemo(
    () => computeMonthlySeries(transactions, 6, periodMode === 'month' ? activeMonth : undefined),
    [activeMonth, periodMode, transactions]
  );

  const categoryBreakdown = useMemo(
    () => computeCategoryBreakdown(filteredTransactions, categories, 'expense'),
    [categories, filteredTransactions]
  );

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const renderDelta = (current, prev, invertColor = false) => {
    if (!previousSummary) return <span className="kpi-delta">Filtro personalizado/anual</span>;
    const delta = computePercentageDelta(current, prev);
    if (delta === null) return <span className="kpi-delta">Sem base no mês anterior</span>;
    const sign = delta > 0 ? '+' : '';
    const isPositive = invertColor ? delta <= 0 : delta >= 0;
    return (
      <span
        className="kpi-delta tabular-nums"
        style={{ color: isPositive ? 'var(--income-color)' : 'var(--expense-color)' }}
      >
        {sign}
        {delta.toFixed(1)}% vs mês anterior
      </span>
    );
  };

  return (
    <AppShell title="Dashboard">
      <section className="card" aria-label="Filtro de período">
        <div className="filters-row">
          <div className="field-group" style={{ minWidth: 180 }}>
            <label className="field-label" htmlFor="dash-period-mode">
              Visualizar por
            </label>
            <select
              id="dash-period-mode"
              className="select"
              value={periodMode}
              onChange={(e) => setPeriodMode(e.target.value)}
            >
              <option value="month">Mês</option>
              <option value="year">Ano</option>
              <option value="custom">Período personalizado</option>
            </select>
          </div>

          {periodMode === 'month' && (
            <div className="field-group" style={{ minWidth: 160 }}>
              <label className="field-label" htmlFor="dash-month">
                Mês de referência
              </label>
              <input
                id="dash-month"
                type="month"
                className="input"
                value={activeMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
              />
            </div>
          )}

          {periodMode === 'year' && (
            <div className="field-group" style={{ minWidth: 140 }}>
              <label className="field-label" htmlFor="dash-year">
                Ano
              </label>
              <select
                id="dash-year"
                className="select"
                value={activeYear}
                onChange={(e) => setSelectedYear(e.target.value)}
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}

          {periodMode === 'custom' && (
            <>
              <div className="field-group">
                <label className="field-label" htmlFor="dash-start">
                  Data inicial
                </label>
                <input
                  id="dash-start"
                  type="date"
                  className="input"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="dash-end">
                  Data final
                </label>
                <input
                  id="dash-end"
                  type="date"
                  className="input"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </>
          )}
        </div>
      </section>

      <section className="kpi-grid" aria-label="Indicadores principais">
        <article className="card kpi-card">
          <div className="kpi-label">
            <span>Entradas</span>
            <ArrowUpRight size={16} color="var(--income-color)" aria-hidden="true" />
          </div>
          <div className="kpi-value tabular-nums amount-income">
            {formatCurrencyBRL(summary.income)}
          </div>
          {renderDelta(summary.income, previousSummary?.income)}
        </article>

        <article className="card kpi-card">
          <div className="kpi-label">
            <span>Saídas</span>
            <ArrowDownRight size={16} color="var(--expense-color)" aria-hidden="true" />
          </div>
          <div className="kpi-value tabular-nums amount-expense">
            {formatCurrencyBRL(summary.expense)}
          </div>
          {renderDelta(summary.expense, previousSummary?.expense, true)}
        </article>

        <article className="card kpi-card">
          <div className="kpi-label">
            <span>Saldo líquido</span>
            <Scale size={16} color="var(--brand-primary)" aria-hidden="true" />
          </div>
          <div className="kpi-value tabular-nums">{formatCurrencyBRL(summary.netBalance)}</div>
          {renderDelta(summary.netBalance, previousSummary?.netBalance)}
        </article>

        <article className="card kpi-card">
          <div className="kpi-label">
            <span>Transações</span>
            <Hash size={16} color="var(--text-muted)" aria-hidden="true" />
          </div>
          <div className="kpi-value tabular-nums">{summary.transactionCount}</div>
          <span className="kpi-delta">
            Transferências internas excluídas dos totais ({formatCurrencyBRL(summary.transferTotal)})
            {summary.removedCount > 0
              ? ` · ${summary.removedCount} removida(s) na origem ignorada(s)`
              : ''}
          </span>
        </article>
      </section>

      <section className="charts-grid">
        <article className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Entradas e Saídas Mensais</h2>
              <p className="card-subtitle">Evolução consolidada (transferências internas ignoradas)</p>
            </div>
          </div>
          <MonthlyCashflowChart data={monthlySeries} />
        </article>

        <article className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Despesas por Categoria</h2>
              <p className="card-subtitle">Distribuição no período selecionado</p>
            </div>
          </div>
          <CategoryDonutChart data={categoryBreakdown} />
        </article>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Últimas movimentações do período</h2>
            <p className="card-subtitle">Resumo rápido de até 6 lançamentos recentes</p>
          </div>
          <Link to="/movimentacoes" className="btn btn-sm">
            Ver todas
          </Link>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Descrição</th>
                <th>Categoria</th>
                <th>Conta</th>
                <th className="text-right">Valor</th>
              </tr>
            </thead>
            <tbody>
              {visibleTransactions.slice(0, 6).map((tx) => {
                const cat = categoryMap.get(tx.categoryId);
                const acc = accountMap.get(tx.accountId);
                return (
                  <tr key={tx.id}>
                    <td className="tabular-nums">{formatDateBR(tx.transactionDate)}</td>
                    <td>{tx.description}</td>
                    <td>
                      <span className="badge badge-neutral">{cat?.name || 'Sem categoria'}</span>
                    </td>
                    <td>{acc?.name || 'Conta'}</td>
                    <td
                      className={`text-right tabular-nums ${
                        tx.type === 'income'
                          ? 'amount-income'
                          : tx.type === 'transfer'
                            ? ''
                            : 'amount-expense'
                      }`}
                    >
                      {formatCurrencyBRL(tx.amount)}
                    </td>
                  </tr>
                );
              })}
              {visibleTransactions.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    Nenhuma movimentação encontrada para este período.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}
