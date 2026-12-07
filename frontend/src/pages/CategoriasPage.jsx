import { useMemo, useState } from 'react';
import { Play, Plus, Trash2 } from 'lucide-react';
import AppShell from '../components/AppShell.jsx';
import { useFinance } from '../context/FinanceContext.jsx';
import { formatCurrencyBRL, formatDateBR } from '../lib/formatters.js';

export default function CategoriasPage() {
  const {
    data,
    addCategory,
    updateCategory,
    deleteCategory,
    addCategoryRule,
    deleteCategoryRule,
    applyRulesToExisting,
    updateTransaction,
    setNotice,
  } = useFinance();

  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState('expense');
  const [catColor, setCatColor] = useState('#0b7a50');

  const [rulePattern, setRulePattern] = useState('');
  const [ruleCategoryId, setRuleCategoryId] = useState('');
  const [rulePriority, setRulePriority] = useState(10);

  const [txFilter, setTxFilter] = useState('uncategorized');
  const [txSearch, setTxSearch] = useState('');

  const uncategorizedCount = useMemo(
    () =>
      data.transactions.filter((t) => !t.categoryId && t.status !== 'removed_at_origin').length,
    [data.transactions]
  );

  const transactionsToCategorize = useMemo(() => {
    const active = data.transactions.filter((t) => t.status !== 'removed_at_origin');
    const byCategory =
      txFilter === 'uncategorized' ? active.filter((t) => !t.categoryId) : active;
    const term = txSearch.trim().toLowerCase();
    const bySearch = term
      ? byCategory.filter((t) => String(t.description || '').toLowerCase().includes(term))
      : byCategory;
    return bySearch.slice(0, 300);
  }, [data.transactions, txFilter, txSearch]);

  const handleCategorize = async (tx, categoryId) => {
    if (!categoryId) return;
    try {
      await updateTransaction(tx.id, { categoryId });
      setNotice({ type: 'success', message: 'Categoria atualizada.' });
    } catch (err) {
      setNotice({
        type: 'danger',
        message: `Não foi possível categorizar: ${err?.message || 'erro desconhecido'}`,
      });
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!catName.trim()) return;
    await addCategory({ name: catName, type: catType, color: catColor });
    setCatName('');
  };

  const handleCreateRule = async (e) => {
    e.preventDefault();
    const targetCat = ruleCategoryId || data.categories[0]?.id;
    if (!rulePattern.trim() || !targetCat) return;
    await addCategoryRule({
      pattern: rulePattern,
      categoryId: targetCat,
      priority: Number(rulePriority) || 10,
    });
    setRulePattern('');
  };

  return (
    <AppShell title="Categorias e Regras">
      <div className="two-col-grid">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Nova categoria</h2>
              <p className="card-subtitle">Crie categorias próprias para receitas ou despesas</p>
            </div>
          </div>

          <form onSubmit={handleCreateCategory} className="filters-row">
            <div className="field-group" style={{ flex: '1 1 180px' }}>
              <label className="field-label" htmlFor="new-cat-name">
                Nome
              </label>
              <input
                id="new-cat-name"
                className="input"
                placeholder="Ex.: Vendas MEI"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                required
              />
            </div>

            <div className="field-group" style={{ minWidth: 130 }}>
              <label className="field-label" htmlFor="new-cat-type">
                Tipo
              </label>
              <select
                id="new-cat-type"
                className="select"
                value={catType}
                onChange={(e) => setCatType(e.target.value)}
              >
                <option value="income">Receita</option>
                <option value="expense">Despesa</option>
              </select>
            </div>

            <div className="field-group" style={{ width: 72 }}>
              <label className="field-label" htmlFor="new-cat-color">
                Cor
              </label>
              <input
                id="new-cat-color"
                type="color"
                className="input"
                style={{ padding: '0.2rem', height: 38 }}
                value={catColor}
                onChange={(e) => setCatColor(e.target.value)}
              />
            </div>

            <button type="submit" className="btn btn-primary">
              <Plus size={16} />
              Adicionar
            </button>
          </form>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Regra automática</h2>
              <p className="card-subtitle">
                Categoriza automaticamente por texto na descrição (nunca sobrescreve edições
                manuais)
              </p>
            </div>
          </div>

          <form onSubmit={handleCreateRule} className="filters-row">
            <div className="field-group" style={{ flex: '1 1 160px' }}>
              <label className="field-label" htmlFor="rule-pattern">
                Se descrição contiver
              </label>
              <input
                id="rule-pattern"
                className="input"
                placeholder="Ex.: supermercado"
                value={rulePattern}
                onChange={(e) => setRulePattern(e.target.value)}
                required
              />
            </div>

            <div className="field-group" style={{ minWidth: 150 }}>
              <label className="field-label" htmlFor="rule-cat">
                Categoria
              </label>
              <select
                id="rule-cat"
                className="select"
                value={ruleCategoryId || data.categories[0]?.id || ''}
                onChange={(e) => setRuleCategoryId(e.target.value)}
              >
                {data.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group" style={{ width: 90 }}>
              <label className="field-label" htmlFor="rule-prio">
                Prioridade
              </label>
              <input
                id="rule-prio"
                type="number"
                className="input"
                value={rulePriority}
                onChange={(e) => setRulePriority(e.target.value)}
              />
            </div>

            <button type="submit" className="btn btn-primary">
              <Plus size={16} />
              Criar regra
            </button>
          </form>
        </section>
      </div>

      <section className="card">
        <div className="card-header">
          <h2 className="card-title">Categorias cadastradas ({data.categories.length})</h2>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Cor</th>
                <th>Nome</th>
                <th>Tipo</th>
                <th className="text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {data.categories.map((cat) => (
                <tr key={cat.id}>
                  <td>
                    <input
                      type="color"
                      aria-label={`Cor de ${cat.name}`}
                      value={cat.color || '#0b7a50'}
                      onChange={(e) => updateCategory(cat.id, { color: e.target.value })}
                      style={{ width: 34, height: 28, border: 'none', background: 'transparent' }}
                    />
                  </td>
                  <td>
                    <input
                      className="input"
                      aria-label={`Nome da categoria ${cat.name}`}
                      value={cat.name}
                      onChange={(e) => updateCategory(cat.id, { name: e.target.value })}
                    />
                  </td>
                  <td>
                    <span
                      className={`badge ${cat.type === 'income' ? 'badge-income' : 'badge-neutral'}`}
                    >
                      {cat.type === 'income' ? 'Receita' : 'Despesa'}
                    </span>
                  </td>
                  <td className="text-right">
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() => deleteCategory(cat.id)}
                      aria-label={`Excluir categoria ${cat.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              Categorizar movimentações ({uncategorizedCount} sem categoria)
            </h2>
            <p className="card-subtitle">
              Escolha a categoria de cada despesa ou receita já registrada. A edição manual fica
              travada e não é sobrescrita pelas regras automáticas.
            </p>
          </div>
        </div>

        <div className="filters-row">
          <div className="field-group" style={{ minWidth: 210 }}>
            <label className="field-label" htmlFor="tx-cat-filter">
              Mostrar
            </label>
            <select
              id="tx-cat-filter"
              className="select"
              value={txFilter}
              onChange={(e) => setTxFilter(e.target.value)}
            >
              <option value="uncategorized">Somente sem categoria</option>
              <option value="all">Todas as movimentações</option>
            </select>
          </div>

          <div className="field-group" style={{ flex: '1 1 240px' }}>
            <label className="field-label" htmlFor="tx-cat-search">
              Buscar pela descrição
            </label>
            <input
              id="tx-cat-search"
              className="input"
              placeholder="Ex.: mercado"
              value={txSearch}
              onChange={(e) => setTxSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Descrição</th>
                <th className="text-right">Valor</th>
                <th>Categoria</th>
              </tr>
            </thead>
            <tbody>
              {transactionsToCategorize.map((tx) => {
                const options = data.categories.filter((c) =>
                  tx.type === 'income' ? c.type === 'income' : c.type === 'expense'
                );
                return (
                  <tr key={tx.id}>
                    <td className="tabular-nums">{formatDateBR(tx.transactionDate)}</td>
                    <td>{tx.description}</td>
                    <td
                      className={`text-right tabular-nums ${
                        tx.type === 'income' ? 'amount-income' : 'amount-expense'
                      }`}
                    >
                      {formatCurrencyBRL(tx.amount)}
                    </td>
                    <td>
                      <select
                        className="select"
                        aria-label={`Categoria de ${tx.description}`}
                        value={tx.categoryId || ''}
                        onChange={(e) => handleCategorize(tx, e.target.value)}
                      >
                        <option value="">Selecionar...</option>
                        {options.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
              {transactionsToCategorize.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    {txFilter === 'uncategorized'
                      ? 'Todas as movimentações já têm categoria.'
                      : 'Nenhuma movimentação encontrada.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {transactionsToCategorize.length === 300 && (
          <p className="card-subtitle" style={{ marginTop: '0.5rem' }}>
            Mostrando as primeiras 300 movimentações. Use a busca para refinar.
          </p>
        )}
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Regras de categorização ({data.categoryRules.length})</h2>
            <p className="card-subtitle">Aplicadas na importação/sincronização ou sob demanda</p>
          </div>
          <button type="button" className="btn btn-sm" onClick={applyRulesToExisting}>
            <Play size={14} />
            Aplicar agora (sem sobrescrever manuais)
          </button>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Prioridade</th>
                <th>Texto na descrição</th>
                <th>Categoria destino</th>
                <th className="text-right">Remover</th>
              </tr>
            </thead>
            <tbody>
              {data.categoryRules.map((rule) => {
                const target = data.categories.find((c) => c.id === rule.categoryId);
                return (
                  <tr key={rule.id}>
                    <td className="tabular-nums">{rule.priority}</td>
                    <td>
                      <code>{rule.pattern}</code>
                    </td>
                    <td>{target?.name || 'Categoria removida'}</td>
                    <td className="text-right">
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() => deleteCategoryRule(rule.id)}
                        aria-label={`Remover regra ${rule.pattern}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}
