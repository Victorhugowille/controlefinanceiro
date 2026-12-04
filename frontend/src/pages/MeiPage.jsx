import { useEffect, useMemo, useState } from 'react';
import { Building2, Save } from 'lucide-react';
import AppShell from '../components/AppShell.jsx';
import { useFinance } from '../context/FinanceContext.jsx';
import { computeMeiSummary } from '../lib/finance.js';
import { formatCurrencyBRL, formatDateBR } from '../lib/formatters.js';

export default function MeiPage() {
  const { data, updatePreferences, updateTransaction, setNotice } = useFinance();
  const availableYears = useMemo(() => {
    const set = new Set(data.transactions.map((t) => t.transactionDate?.slice(0, 4)).filter(Boolean));
    const list = Array.from(set).sort().reverse();
    return list.length > 0 ? list : ['2026'];
  }, [data.transactions]);

  const [selectedYear, setSelectedYear] = useState(() => availableYears[0]);
  const [limitInput, setLimitInput] = useState(() =>
    data.preferences?.meiAnnualLimit ? String(data.preferences.meiAnnualLimit) : ''
  );
  const activeYear = availableYears.includes(selectedYear) ? selectedYear : availableYears[0];

  useEffect(() => {
    if (data.preferences?.meiAnnualLimit) {
      setLimitInput(String(data.preferences.meiAnnualLimit));
    }
  }, [data.preferences?.meiAnnualLimit]);

  const meiSummary = useMemo(
    () =>
      computeMeiSummary(
        data.transactions,
        activeYear,
        data.preferences?.meiAnnualLimit ?? 0
      ),
    [activeYear, data.preferences?.meiAnnualLimit, data.transactions]
  );

  const yearTransactions = useMemo(
    () => data.transactions.filter((t) => t.transactionDate?.startsWith(String(activeYear))),
    [activeYear, data.transactions]
  );

  const handleSaveLimit = async (e) => {
    e.preventDefault();
    const numeric = Number(limitInput);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setNotice({
        type: 'warning',
        message:
          'Informe um limite anual maior que zero. O teto do MEI não é fixado no código: use o valor aplicável ao seu enquadramento.',
      });
      return;
    }
    await updatePreferences({ meiAnnualLimit: numeric });
    setNotice({ type: 'success', message: 'Limite anual do MEI atualizado.' });
  };

  return (
    <AppShell title="Controle MEI">
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Limite anual de faturamento MEI (configurável)</h2>
            <p className="card-subtitle">
              Apenas entradas marcadas como <strong>Empresa (MEI)</strong> entram no cálculo.
              Transferências internas nunca contam como receita ou despesa.
            </p>
          </div>
          <Building2 size={20} color="var(--brand-primary)" aria-hidden="true" />
        </div>

        {!data.preferences?.meiAnnualLimit && (
          <div className="alert alert-warning" role="alert" style={{ marginBottom: '1rem' }}>
            O teto anual do MEI ainda não foi configurado. Informe abaixo o valor aplicável ao seu
            enquadramento; ele não é fixado no código.
          </div>
        )}

        <form onSubmit={handleSaveLimit} className="filters-row">
          <div className="field-group" style={{ minWidth: 120 }}>
            <label className="field-label" htmlFor="mei-year">
              Ano-calendário
            </label>
            <select
              id="mei-year"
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

          <div className="field-group" style={{ width: 200 }}>
            <label className="field-label" htmlFor="mei-limit">
              Limite anual configurado (R$)
            </label>
            <input
              id="mei-limit"
              type="number"
              min="1"
              step="0.01"
              className="input"
              value={limitInput}
              onChange={(e) => setLimitInput(e.target.value)}
              placeholder="Informe o teto anual"
              required
            />
          </div>

          <button type="submit" className="btn btn-primary">
            <Save size={16} />
            Salvar limite
          </button>
        </form>

        <div style={{ marginTop: '1.25rem' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginBottom: '0.45rem',
              fontSize: '0.9rem',
            }}
          >
            <span className="tabular-nums">
              Faturado em {meiSummary.year}:{' '}
              <strong>{formatCurrencyBRL(meiSummary.revenueEmpresa)}</strong>
            </span>
            <span className="tabular-nums">
              Teto:{' '}
              <strong>
                {meiSummary.annualLimit > 0
                  ? formatCurrencyBRL(meiSummary.annualLimit)
                  : 'não configurado'}
              </strong>
              {meiSummary.annualLimit > 0 ? ` (${meiSummary.percentage.toFixed(1)}%)` : ''}
            </span>
          </div>
          <div
            className="progress-track"
            role="progressbar"
            aria-valuenow={Math.min(100, Math.round(meiSummary.percentage))}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={`progress-fill ${meiSummary.status}`}
              style={{ width: `${Math.min(100, meiSummary.percentage)}%` }}
            />
          </div>
          <p className="card-subtitle tabular-nums" style={{ marginTop: '0.5rem' }}>
            Margem restante no ano: {formatCurrencyBRL(meiSummary.remainingLimit)}
          </p>
        </div>
      </section>

      <section className="kpi-grid">
        <article className="card kpi-card">
          <div className="kpi-label">Receitas Empresa (MEI)</div>
          <div className="kpi-value tabular-nums amount-income">
            {formatCurrencyBRL(meiSummary.revenueEmpresa)}
          </div>
        </article>
        <article className="card kpi-card">
          <div className="kpi-label">Despesas Empresa (MEI)</div>
          <div className="kpi-value tabular-nums amount-expense">
            {formatCurrencyBRL(meiSummary.expenseEmpresa)}
          </div>
        </article>
        <article className="card kpi-card">
          <div className="kpi-label">Despesas Pessoais</div>
          <div className="kpi-value tabular-nums">
            {formatCurrencyBRL(meiSummary.expensePessoal)}
          </div>
        </article>
        <article className="card kpi-card">
          <div className="kpi-label">Transferências Internas (neutras)</div>
          <div className="kpi-value tabular-nums">
            {formatCurrencyBRL(meiSummary.transferTotal)}
          </div>
        </article>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Classificação Empresa vs Pessoal ({activeYear})</h2>
            <p className="card-subtitle">
              Ajuste o enquadramento de cada movimentação para manter o cálculo MEI exato
            </p>
          </div>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Descrição</th>
                <th>Enquadramento</th>
                <th className="text-right">Valor</th>
              </tr>
            </thead>
            <tbody>
              {yearTransactions.slice(0, 20).map((tx) => (
                <tr key={tx.id}>
                  <td className="tabular-nums">{formatDateBR(tx.transactionDate)}</td>
                  <td>{tx.description}</td>
                  <td>
                    <select
                      aria-label={`Enquadramento MEI de ${tx.description}`}
                      className="select"
                      style={{ maxWidth: 200, padding: '0.3rem 0.5rem' }}
                      value={tx.scope || 'pessoal'}
                      onChange={(e) => updateTransaction(tx.id, { scope: e.target.value })}
                    >
                      <option value="empresa">Empresa (MEI)</option>
                      <option value="pessoal">Pessoal</option>
                      <option value="transferencia">Transferência interna</option>
                    </select>
                  </td>
                  <td
                    className={`text-right tabular-nums ${
                      tx.type === 'income' ? 'amount-income' : 'amount-expense'
                    }`}
                  >
                    {formatCurrencyBRL(tx.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}
