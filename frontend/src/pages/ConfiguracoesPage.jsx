import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, RefreshCw, ShieldAlert, Trash2, Upload } from 'lucide-react';
import AppShell from '../components/AppShell.jsx';
import { useFinance } from '../context/FinanceContext.jsx';
import { formatDateBR, formatDateTimeBR } from '../lib/formatters.js';
import { supabase, WORKER_URL } from '../lib/supabaseClient.js';

function decodeJwtClaims(token) {
  try {
    const part = String(token || '').split('.')[1];
    if (!part) return null;
    let base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4 !== 0) base64 += '=';
    const json = JSON.parse(atob(base64));
    return {
      aal: json.aal || 'ausente',
      role: json.role || 'ausente',
      sub: String(json.sub || '').slice(0, 8),
      methods: Array.isArray(json.amr)
        ? json.amr.map((item) => item?.method).filter(Boolean).join(', ')
        : 'ausente',
    };
  } catch {
    return null;
  }
}

function triggerDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function ConfiguracoesPage() {
  const {
    mode,
    session,
    aalInfo,
    data,
    theme,
    busy,
    dataError,
    supabasePaused,
    isSupabaseConfigured,
    toggleTheme,
    syncWithPluggy,
    exportCsv,
    exportBackupJson,
    restoreBackupJson,
    deleteAllFinancialData,
    signOut,
    reloadData,
    setNotice,
  } = useFinance();

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [diag, setDiag] = useState(null);

  const runDiagnostic = useCallback(async () => {
    if (!supabase) {
      setDiag({ configured: false });
      return;
    }
    setDiag({ running: true });
    try {
      const {
        data: { session: current },
      } = await supabase.auth.getSession();
      if (!current) {
        setDiag({ session: false });
        return;
      }

      const claims = decodeJwtClaims(current.access_token);
      const { count, error } = await supabase
        .from('transactions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', current.user.id);

      setDiag({
        session: true,
        claims,
        txCount: typeof count === 'number' ? count : null,
        txError: error ? `${error.code ? `${error.code}: ` : ''}${error.message}` : null,
      });
    } catch (err) {
      setDiag({ session: true, error: String(err?.message || 'falha desconhecida').slice(0, 200) });
    }
  }, []);

  useEffect(() => {
    runDiagnostic();
  }, [runDiagnostic]);

  const consentDaysLeft = (() => {
    if (!data.syncInfo?.consentExpiresAt) return null;
    const diff = new Date(data.syncInfo.consentExpiresAt).getTime() - Date.now();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  })();

  const handleExportCsv = async () => {
    const csv = await exportCsv();
    triggerDownload(csv, `movimentacoes-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8;');
  };

  const handleExportJson = async () => {
    const json = await exportBackupJson();
    triggerDownload(
      json,
      `backup-financeiro-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json'
    );
  };

  const handleRestoreFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setNotice({ type: 'danger', message: 'Backup excede o limite de 5 MB.' });
      return;
    }
    try {
      const text = await file.text();
      await restoreBackupJson(text);
    } catch (err) {
      setNotice({ type: 'danger', message: err.message || 'Falha ao restaurar backup.' });
    }
  };

  const handleDeleteAll = async () => {
    await deleteAllFinancialData();
    setConfirmDelete(false);
  };

  return (
    <AppShell title="Configurações e Privacidade">
      <div className="two-col-grid">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Conexão Meu Pluggy (Sicredi PJ)</h2>
              <p className="card-subtitle">
                Os itens do Meu Pluggy atualizam automaticamente a cada 24 horas e não permitem
                atualização manual sob demanda no banco. O botão abaixo apenas busca o que o Meu
                Pluggy já sincronizou.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.9rem' }}>
            <div>
              Status atual:{' '}
              <span className={`badge ${mode === 'demo' ? 'badge-warning' : 'badge-info'}`}>
                {mode === 'demo' ? 'Demonstração (desconectado)' : data.syncInfo?.status || 'Pronto'}
              </span>
            </div>
            <div>
              Última atualização: <strong>{formatDateTimeBR(data.syncInfo?.lastSync)}</strong>
            </div>
            <div>
              Expiração do consentimento (1 ano):{' '}
              <strong>
                {data.syncInfo?.consentExpiresAt
                  ? formatDateBR(data.syncInfo.consentExpiresAt)
                  : 'Não informada'}
              </strong>
            </div>

            {consentDaysLeft !== null && consentDaysLeft <= 0 && (
              <div className="alert alert-danger" role="alert">
                O consentimento Open Finance está expirado. Renove a autorização no portal Meu
                Pluggy para voltar a sincronizar.
              </div>
            )}

            {consentDaysLeft !== null && consentDaysLeft > 0 && consentDaysLeft <= 30 && (
              <div className="alert alert-warning" role="alert">
                Seu consentimento Open Finance expira em {consentDaysLeft} dias. Renove diretamente
                no portal Meu Pluggy antes do vencimento para evitar interrupções.
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.4rem' }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={syncWithPluggy}
              >
                <RefreshCw size={16} />
                {busy ? 'Buscando...' : 'Atualizar movimentações'}
              </button>
              <a
                href="https://meu.pluggy.ai"
                target="_blank"
                rel="noopener noreferrer"
                className="btn"
              >
                Gerenciar / revogar no Meu Pluggy
              </a>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Aparência e Atalhos</h2>
              <p className="card-subtitle">Personalize tema, categorias e sessão</p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Tema atual: {theme === 'dark' ? 'Escuro' : 'Claro'}</span>
              <button type="button" className="btn" onClick={toggleTheme}>
                Alternar tema
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Gerenciar categorias e regras automáticas</span>
              <Link to="/categorias" className="btn">
                Abrir categorias
              </Link>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Encerrar sessão atual</span>
              <button type="button" className="btn btn-danger" onClick={signOut}>
                Logout
              </button>
            </div>
          </div>
        </section>
      </div>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Diagnóstico de conexão</h2>
            <p className="card-subtitle">
              Mostra apenas estado técnico (modo, MFA e contagens). Nenhum valor, descrição ou
              documento é exibido.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.9rem' }}>
          <div>
            Modo atual: <code>{mode}</code>
          </div>
          <div>
            Supabase configurado no build: <strong>{isSupabaseConfigured ? 'sim' : 'não'}</strong>
          </div>
          <div>
            URL do Worker no build: <strong>{WORKER_URL ? 'definida' : 'ausente'}</strong>
          </div>
          <div>
            Usuário: <strong>{session?.user?.email || 'sem sessão'}</strong>
          </div>
          <div>
            MFA (atual / próximo nível):{' '}
            <code>
              {aalInfo?.currentLevel || '-'} / {aalInfo?.nextLevel || '-'}
            </code>
          </div>
          <div>
            Movimentações carregadas: <strong>{data.transactions.length}</strong> · Contas:{' '}
            <strong>{data.accounts.length}</strong> · Categorias:{' '}
            <strong>{data.categories.length}</strong>
          </div>
          <div>
            Último status de sincronização: <code>{data.syncInfo?.status || 'idle'}</code>
          </div>
          <div>
            Erro de carregamento:{' '}
            <code>
              {dataError
                ? `${dataError.code ? `${dataError.code}: ` : ''}${dataError.message}`
                : 'nenhum'}
            </code>
          </div>
          <div>
            Claim <code>aal</code> no token atual:{' '}
            <strong>{diag?.claims?.aal || '-'}</strong> · métodos:{' '}
            <code>{diag?.claims?.methods || '-'}</code>
          </div>
          <div>
            Consulta direta em <code>transactions</code> do seu usuário:{' '}
            <strong>{diag?.txCount ?? '-'}</strong>
          </div>
          {diag?.txError && (
            <div className="alert alert-danger" role="alert">
              Erro na consulta direta: <code>{diag.txError}</code>
            </div>
          )}
          {diag?.claims && diag.claims.aal !== 'aal2' && (
            <div className="alert alert-warning" role="alert">
              O token atual não está como <code>aal2</code>; por isso a RLS bloqueia as
              movimentações. Saia e entre novamente concluindo o código TOTP.
            </div>
          )}

          {supabasePaused && (
            <div className="alert alert-warning" role="alert">
              O Supabase não respondeu como esperado. Se o projeto ficou dias sem uso, reative-o no
              painel do Supabase.
            </div>
          )}

          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn"
              disabled={busy || mode !== 'authenticated'}
              onClick={async () => {
                await reloadData();
                await runDiagnostic();
              }}
            >
              <RefreshCw size={16} />
              {busy ? 'Recarregando...' : 'Recarregar dados agora'}
            </button>
            <button type="button" className="btn" onClick={runDiagnostic}>
              Rodar diagnóstico
            </button>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Backup, Exportação e Exclusão (LGPD)</h2>
            <p className="card-subtitle">
              O plano gratuito do Supabase não possui backup automático. Exporte seus dados com
              frequência e nunca salve backups no repositório Git.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn" onClick={handleExportCsv}>
            <Download size={16} />
            Exportar CSV (seguro)
          </button>

          <button type="button" className="btn" onClick={handleExportJson}>
            <Download size={16} />
            Exportar Backup JSON
          </button>

          <label className="btn" style={{ cursor: 'pointer' }}>
            <Upload size={16} />
            Restaurar Backup JSON
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleRestoreFile}
              style={{ display: 'none' }}
            />
          </label>

          {!confirmDelete ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 size={16} />
              Apagar todos os dados financeiros
            </button>
          ) : (
            <div className="alert alert-danger" role="alert">
              <ShieldAlert size={18} />
              <span>Confirmar exclusão irreversível de movimentações, orçamentos e regras?</span>
              <button type="button" className="btn btn-sm btn-danger" onClick={handleDeleteAll}>
                Sim, apagar tudo
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setConfirmDelete(false)}>
                Cancelar
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Registro de Auditoria ({data.auditLogs.length})</h2>
            <p className="card-subtitle">
              Eventos de acesso, sincronização, importação, exportação e exclusão (sem dados
              sensíveis)
            </p>
          </div>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Data/Hora</th>
                <th>Ação</th>
                <th>Detalhes</th>
              </tr>
            </thead>
            <tbody>
              {data.auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="tabular-nums">{formatDateTimeBR(log.createdAt)}</td>
                  <td>
                    <code>{log.action}</code>
                  </td>
                  <td>{log.details}</td>
                </tr>
              ))}
              {data.auditLogs.length === 0 && (
                <tr>
                  <td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    Nenhum evento registrado ainda.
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
