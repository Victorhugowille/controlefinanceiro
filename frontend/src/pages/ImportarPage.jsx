import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileUp } from 'lucide-react';
import AppShell from '../components/AppShell.jsx';
import { useFinance } from '../context/FinanceContext.jsx';
import { formatCurrencyBRL, formatDateBR } from '../lib/formatters.js';
import {
  classifyImportedTransactions,
  parseCsvText,
  parseOfxText,
  validateImportFile,
} from '../lib/importers.js';

export default function ImportarPage() {
  const { data, importTransactions, setNotice } = useFinance();
  const [selectedAccountId, setSelectedAccountId] = useState(
    () => data.accounts[0]?.id || 'manual-account'
  );
  const [previewRows, setPreviewRows] = useState([]);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (
      selectedAccountId !== 'manual-account' &&
      data.accounts.length > 0 &&
      !data.accounts.some((acc) => acc.id === selectedAccountId)
    ) {
      setSelectedAccountId(data.accounts[0].id);
    }
  }, [data.accounts, selectedAccountId]);

  const categoryMap = useMemo(
    () => new Map(data.categories.map((c) => [c.id, c])),
    [data.categories]
  );

  const defaultExpenseCatId =
    data.categories.find((c) => c.name === 'Outros')?.id || data.categories[0]?.id || null;
  const defaultIncomeCatId =
    data.categories.find((c) => c.type === 'income')?.id || data.categories[0]?.id || null;

  const handleFileChange = async (e) => {
    setError('');
    setPreviewRows([]);
    const file = e.target.files?.[0];
    const check = validateImportFile(file);
    if (!check.valid) {
      setError(check.error);
      return;
    }

    setFileName(file.name);
    try {
      const content = await file.text();
      const options = {
        accountId: selectedAccountId,
        rules: data.categoryRules,
        defaultExpenseCategoryId: defaultExpenseCatId,
        defaultIncomeCategoryId: defaultIncomeCatId,
      };
      const parsed = file.name.toLowerCase().endsWith('.ofx')
        ? parseOfxText(content, options)
        : parseCsvText(content, options);

      const classified = classifyImportedTransactions(
        parsed,
        data.transactions,
        selectedAccountId
      );
      setPreviewRows(classified);
    } catch (err) {
      setError(err.message || 'Falha ao ler arquivo.');
    }
  };

  const toggleRowSelection = (idx) => {
    setPreviewRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, selected: !row.selected } : row))
    );
  };

  const handleConfirmImport = async () => {
    const selected = previewRows.filter((r) => r.selected);
    if (selected.length === 0) {
      setError('Selecione ao menos uma movimentação nova para importar.');
      return;
    }
    const sourceLabel = fileName.toLowerCase().endsWith('.ofx') ? 'OFX' : 'CSV';
    const result = await importTransactions(selectedAccountId, selected, sourceLabel);
    setNotice({
      type: 'success',
      message: `Importação concluída: ${result.imported} movimentações adicionadas sem duplicidade.`,
    });
    setPreviewRows([]);
    setFileName('');
  };

  return (
    <AppShell title="Importar Extratos (OFX e CSV)">
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Importação manual independente do Meu Pluggy</h2>
            <p className="card-subtitle">
              Envie extratos .ofx ou .csv (máximo 2 MB). CPF, CNPJ e chaves Pix nas descrições são
              mascarados automaticamente antes da pré-visualização e gravação.
            </p>
          </div>
          <FileUp size={20} color="var(--brand-primary)" aria-hidden="true" />
        </div>

        <div className="filters-row">
          <div className="field-group" style={{ minWidth: 220 }}>
            <label className="field-label" htmlFor="imp-account">
              Conta de destino
            </label>
            <select
              id="imp-account"
              className="select"
              value={selectedAccountId}
              onChange={(e) => setSelectedAccountId(e.target.value)}
            >
              <option value="manual-account">Sicredi PJ MEI (Importação Manual)</option>
              {data.accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group" style={{ flex: '1 1 260px' }}>
            <label className="field-label" htmlFor="imp-file">
              Arquivo de extrato (.ofx ou .csv)
            </label>
            <input
              id="imp-file"
              type="file"
              accept=".ofx,.csv,text/csv"
              className="input"
              onChange={handleFileChange}
            />
          </div>
        </div>

        {error && (
          <div className="alert alert-danger" role="alert" style={{ marginTop: '1rem' }}>
            {error}
          </div>
        )}
      </section>

      {previewRows.length > 0 && (
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                Pré-visualização ({previewRows.length} linhas em {fileName})
              </h2>
              <p className="card-subtitle">
                Registros já existentes são desmarcados; possíveis duplicidades com a API ficam
                sinalizadas para sua revisão.
              </p>
            </div>
            <button type="button" className="btn btn-primary" onClick={handleConfirmImport}>
              <CheckCircle2 size={16} />
              Confirmar importação ({previewRows.filter((r) => r.selected).length})
            </button>
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Importar</th>
                  <th>Data</th>
                  <th>Descrição (mascarada)</th>
                  <th>Categoria sugerida</th>
                  <th>Status</th>
                  <th className="text-right">Valor</th>
                </tr>
              </thead>
              <tbody>
                {previewRows.map((row, idx) => {
                  const cat = categoryMap.get(row.categoryId);
                  return (
                    <tr key={`${row.externalId}-${idx}`}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Selecionar ${row.description}`}
                          checked={row.selected}
                          disabled={row.importStatus === 'exact'}
                          onChange={() => toggleRowSelection(idx)}
                        />
                      </td>
                      <td className="tabular-nums">{formatDateBR(row.transactionDate)}</td>
                      <td>{row.description}</td>
                      <td>{cat?.name || 'Sem categoria'}</td>
                      <td>
                        {row.importStatus === 'new' && (
                          <span className="badge badge-income">Nova</span>
                        )}
                        {row.importStatus === 'exact' && (
                          <span className="badge badge-neutral">Já importada</span>
                        )}
                        {row.importStatus === 'possible_duplicate' && (
                          <span className="badge badge-warning">
                            <AlertTriangle size={12} />
                            Possível duplicidade ({row.conflictWith?.source}) — revisar
                          </span>
                        )}
                      </td>
                      <td
                        className={`text-right tabular-nums ${
                          row.amount >= 0 ? 'amount-income' : 'amount-expense'
                        }`}
                      >
                        {formatCurrencyBRL(row.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </AppShell>
  );
}
