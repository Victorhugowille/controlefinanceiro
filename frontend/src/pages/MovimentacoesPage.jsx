import { useMemo, useState } from 'react';
import { Lock } from 'lucide-react';
import AppShell from '../components/AppShell.jsx';
import { useFinance } from '../context/FinanceContext.jsx';
import { formatCurrencyBRL, formatDateBR } from '../lib/formatters.js';

const PAGE_SIZE = 10;

export default function MovimentacoesPage() {
  const { data, updateTransaction } = useFinance();
  const { transactions, categories, accounts } = data;

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [sortBy, setSortBy] = useState('date_desc');
  const [page, setPage] = useState(1);

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const minVal = minAmount !== '' ? Number(minAmount) : null;
    const maxVal = maxAmount !== '' ? Number(maxAmount) : null;

    const list = transactions.filter((tx) => {
      if (query && !tx.description.toLowerCase().includes(query)) return false;
      if (categoryFilter !== 'all' && tx.categoryId !== categoryFilter) return false;
      if (statusFilter === 'active' && tx.status === 'removed_at_origin') return false;
      if (statusFilter === 'needs_review' && tx.status !== 'needs_review') return false;
      if (statusFilter === 'removed' && tx.status !== 'removed_at_origin') return false;
      if (startDate && tx.transactionDate < startDate) return false;
      if (endDate && tx.transactionDate > endDate) return false;
      const absAmt = Math.abs(Number(tx.amount) || 0);
      if (minVal !== null && Number.isFinite(minVal) && absAmt < minVal) return false;
      if (maxVal !== null && Number.isFinite(maxVal) && absAmt > maxVal) return false;
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'date_asc') return a.transactionDate.localeCompare(b.transactionDate);
      if (sortBy === 'amount_desc') return Math.abs(b.amount) - Math.abs(a.amount);
      if (sortBy === 'amount_asc') return Math.abs(a.amount) - Math.abs(b.amount);
      return b.transactionDate.localeCompare(a.transactionDate);
    });
  }, [categoryFilter, endDate, maxAmount, minAmount, search, sortBy, startDate, statusFilter, transactions]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <AppShell title="Movimentações">
      <section className="card" aria-label="Filtros de movimentações">
        <div className="filters-row">
          <div className="field-group" style={{ flex: '1 1 220px' }}>
            <label className="field-label" htmlFor="tx-search">
              Buscar por descrição
            </label>
            <input
              id="tx-search"
              type="search"
              className="input"
              placeholder="Ex.: Pix, Supermercado, DAS..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="field-group" style={{ minWidth: 165 }}>
            <label className="field-label" htmlFor="tx-cat">
              Categoria
            </label>
            <select
              id="tx-cat"
              className="select"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">Todas</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group" style={{ minWidth: 175 }}>
            <label className="field-label" htmlFor="tx-status">
              Situação
            </label>
            <select
              id="tx-status"
              className="select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">Todas</option>
              <option value="active">Ativas (ignora removidas)</option>
              <option value="needs_review">Revisar duplicidade</option>
              <option value="removed">Removidas na origem</option>
            </select>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="tx-start">
              De
            </label>
            <input
              id="tx-start"
              type="date"
              className="input"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="tx-end">
              Até
            </label>
            <input
              id="tx-end"
              type="date"
              className="input"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="field-group" style={{ width: 115 }}>
            <label className="field-label" htmlFor="tx-min">
              Valor mín.
            </label>
            <input
              id="tx-min"
              type="number"
              min="0"
              step="0.01"
              className="input"
              placeholder="0,00"
              value={minAmount}
              onChange={(e) => {
                setMinAmount(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="field-group" style={{ width: 115 }}>
            <label className="field-label" htmlFor="tx-max">
              Valor máx.
            </label>
            <input
              id="tx-max"
              type="number"
              min="0"
              step="0.01"
              className="input"
              placeholder="0,00"
              value={maxAmount}
              onChange={(e) => {
                setMaxAmount(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="field-group" style={{ minWidth: 165 }}>
            <label className="field-label" htmlFor="tx-sort">
              Ordenar por
            </label>
            <select
              id="tx-sort"
              className="select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="date_desc">Data (mais recente)</option>
              <option value="date_asc">Data (mais antiga)</option>
              <option value="amount_desc">Valor (maior)</option>
              <option value="amount_asc">Valor (menor)</option>
            </select>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Lançamentos ({filtered.length})</h2>
            <p className="card-subtitle">
              Edições manuais de categoria ficam protegidas contra sobrescrita na sincronização.
            </p>
          </div>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Descrição</th>
                <th>Categoria</th>
                <th>Tipo</th>
                <th>Enquadramento</th>
                <th>Conta</th>
                <th className="text-right">Valor</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((tx) => {
                const account = accountMap.get(tx.accountId);
                return (
                  <tr key={tx.id}>
                    <td className="tabular-nums">{formatDateBR(tx.transactionDate)}</td>
                    <td>
                      <div>{tx.description}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        Origem: {tx.source}
                      </div>
                      {tx.status === 'removed_at_origin' && (
                        <span className="badge badge-neutral" style={{ marginTop: '0.25rem' }}>
                          Removida na origem (fora dos totais)
                        </span>
                      )}
                      {tx.status === 'needs_review' && (
                        <div style={{ marginTop: '0.25rem', display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
                          <span className="badge badge-warning">Revisar possível duplicidade</span>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => updateTransaction(tx.id, { status: 'active' })}
                          >
                            Marcar revisada
                          </button>
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <select
                          aria-label={`Categoria de ${tx.description}`}
                          className="select"
                          style={{ minWidth: 145, padding: '0.3rem 0.5rem' }}
                          value={tx.categoryId || ''}
                          onChange={(e) =>
                            updateTransaction(tx.id, { categoryId: e.target.value || null })
                          }
                        >
                          <option value="">Sem categoria</option>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        {tx.categoryLocked && (
                          <span title="Categoria travada manualmente">
                            <Lock size={14} color="var(--brand-primary)" aria-label="Travada" />
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          tx.type === 'income'
                            ? 'badge-income'
                            : tx.type === 'transfer'
                              ? 'badge-info'
                              : 'badge-expense'
                        }`}
                      >
                        {tx.type === 'income'
                          ? 'Entrada'
                          : tx.type === 'transfer'
                            ? 'Transferência'
                            : 'Saída'}
                      </span>
                    </td>
                    <td>
                      <select
                        aria-label={`Enquadramento de ${tx.description}`}
                        className="select"
                        style={{ minWidth: 130, padding: '0.3rem 0.5rem' }}
                        value={tx.scope || 'pessoal'}
                        onChange={(e) => updateTransaction(tx.id, { scope: e.target.value })}
                      >
                        <option value="empresa">Empresa (MEI)</option>
                        <option value="pessoal">Pessoal</option>
                        <option value="transferencia">Transferência interna</option>
                      </select>
                    </td>
                    <td>{account?.name || 'Conta'}</td>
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

              {pageItems.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    Nenhuma movimentação corresponde aos filtros aplicados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: '1rem',
            gap: '0.75rem',
          }}
        >
          <span className="card-subtitle">
            Página {safePage} de {totalPages}
          </span>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn btn-sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Anterior
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Próxima
            </button>
          </div>
        </div>
      </section>
    </AppShell>
  );
}
