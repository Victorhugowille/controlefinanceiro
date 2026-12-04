import { useMemo, useState } from 'react';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import AppShell from '../components/AppShell.jsx';
import { useFinance } from '../context/FinanceContext.jsx';
import { computeBudgetProgress } from '../lib/finance.js';
import { formatCurrencyBRL, getMonthKey } from '../lib/formatters.js';

export default function OrcamentoPage() {
  const { data, upsertBudget, deleteBudget } = useFinance();
  const expenseCategories = useMemo(
    () => data.categories.filter((c) => c.type !== 'income'),
    [data.categories]
  );

  const availableMonths = useMemo(() => {
    const set = new Set(data.transactions.map((t) => getMonthKey(t.transactionDate)).filter(Boolean));
    const list = Array.from(set).sort().reverse();
    return list.length > 0 ? list : ['2026-12'];
  }, [data.transactions]);

  const [monthKey, setMonthKey] = useState(() => availableMonths[0]);
  const [categoryId, setCategoryId] = useState('');
  const [monthlyLimit, setMonthlyLimit] = useState('');

  const activeMonth = availableMonths.includes(monthKey) ? monthKey : availableMonths[0];

  const progressList = useMemo(
    () => computeBudgetProgress(data.transactions, data.budgets, data.categories, activeMonth),
    [activeMonth, data.budgets, data.categories, data.transactions]
  );

  const handleSave = async (e) => {
    e.preventDefault();
    const targetCat = categoryId || expenseCategories[0]?.id;
    if (!targetCat || !monthlyLimit) return;
    await upsertBudget(targetCat, Number(monthlyLimit));
    setMonthlyLimit('');
  };

  return (
    <AppShell title="Orçamento Mensal">
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Definir limite mensal por categoria</h2>
            <p className="card-subtitle">Alertas visuais são exibidos a partir de 80% do limite</p>
          </div>
        </div>

        <form onSubmit={handleSave} className="filters-row">
          <div className="field-group">
            <label className="field-label" htmlFor="budget-month">
              Mês analisado
            </label>
            <input
              id="budget-month"
              type="month"
              className="input"
              value={activeMonth}
              onChange={(e) => setMonthKey(e.target.value)}
            />
          </div>

          <div className="field-group" style={{ minWidth: 180 }}>
            <label className="field-label" htmlFor="budget-cat">
              Categoria de despesa
            </label>
            <select
              id="budget-cat"
              className="select"
              value={categoryId || expenseCategories[0]?.id || ''}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group" style={{ width: 160 }}>
            <label className="field-label" htmlFor="budget-limit">
              Limite mensal (R$)
            </label>
            <input
              id="budget-limit"
              type="number"
              min="1"
              step="0.01"
              className="input"
              placeholder="1000,00"
              value={monthlyLimit}
              onChange={(e) => setMonthlyLimit(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary">
            <Plus size={16} />
            Salvar limite
          </button>
        </form>
      </section>

      <section className="two-col-grid">
        {progressList.map((item) => (
          <article key={item.id} className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">{item.categoryName}</h3>
                <p className="card-subtitle tabular-nums">
                  Gasto: {formatCurrencyBRL(item.spent)} de {formatCurrencyBRL(item.monthlyLimit)} (
                  {item.percentage.toFixed(1)}%)
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                {item.status !== 'ok' && (
                  <span
                    className={`badge ${
                      item.status === 'exceeded' ? 'badge-expense' : 'badge-warning'
                    }`}
                  >
                    <AlertTriangle size={12} />
                    {item.status === 'exceeded' ? 'Limite excedido' : 'Atenção (>=80%)'}
                  </span>
                )}
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => deleteBudget(item.id)}
                  aria-label={`Remover orçamento de ${item.categoryName}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            <div className="progress-track" role="progressbar" aria-valuenow={Math.min(100, Math.round(item.percentage))} aria-valuemin={0} aria-valuemax={100}>
              <div
                className={`progress-fill ${item.status}`}
                style={{ width: `${Math.min(100, item.percentage)}%` }}
              />
            </div>

            <p className="card-subtitle tabular-nums" style={{ marginTop: '0.6rem' }}>
              {item.remaining >= 0
                ? `Disponível no mês: ${formatCurrencyBRL(item.remaining)}`
                : `Excedido em: ${formatCurrencyBRL(Math.abs(item.remaining))}`}
            </p>
          </article>
        ))}

        {progressList.length === 0 && (
          <article className="card">
            <p className="card-subtitle">Nenhum orçamento configurado ainda.</p>
          </article>
        )}
      </section>
    </AppShell>
  );
}
