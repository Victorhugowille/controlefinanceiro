import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  ArrowLeftRight,
  Building2,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PiggyBank,
  Settings,
  ShieldCheck,
  Sun,
  Tags,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext.jsx';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/movimentacoes', label: 'Movimentações', icon: ArrowLeftRight },
  { to: '/categorias', label: 'Categorias', icon: Tags },
  { to: '/orcamento', label: 'Orçamento', icon: PiggyBank },
  { to: '/mei', label: 'MEI', icon: Building2 },
  { to: '/importar', label: 'Importar OFX/CSV', icon: Upload },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
  { to: '/privacidade', label: 'Privacidade (LGPD)', icon: ShieldCheck },
];

export default function AppShell({ title, children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { mode, theme, toggleTheme, signOut, notice, setNotice, supabasePaused } = useFinance();

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Pular para o conteúdo principal
      </a>

      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`} aria-label="Navegação principal">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            <Wallet size={20} />
          </div>
          <div>
            <div className="brand-title">Controle MEI</div>
            <div className="brand-subtitle">Sicredi PJ &amp; Pessoal</div>
          </div>
          {mobileOpen && (
            <button
              type="button"
              className="btn btn-sm"
              style={{ marginLeft: 'auto' }}
              onClick={() => setMobileOpen(false)}
              aria-label="Fechar menu"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <ul className="nav-list">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                  onClick={() => setMobileOpen(false)}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              </li>
            );
          })}
        </ul>

        <div className="sidebar-footer">
          <button type="button" className="btn btn-sm" onClick={toggleTheme}>
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            <span>{theme === 'dark' ? 'Tema claro' : 'Tema escuro'}</span>
          </button>
          <button type="button" className="btn btn-sm" onClick={signOut}>
            <LogOut size={15} />
            <span>{mode === 'demo' ? 'Sair da demonstração' : 'Sair da conta'}</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        {mode === 'demo' && (
          <div className="demo-banner" role="status">
            <span>
              MODO DEMONSTRAÇÃO — Exibindo apenas dados fictícios. Nenhuma informação bancária real
              está conectada ou misturada.
            </span>
            <NavLink to="/login" className="btn btn-sm">
              Entrar com conta real
            </NavLink>
          </div>
        )}

        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="btn btn-sm mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menu de navegação"
            >
              <Menu size={18} />
            </button>
            <h1 className="topbar-title">{title}</h1>
          </div>
          <div className="topbar-actions">
            <span className={`badge ${mode === 'demo' ? 'badge-warning' : 'badge-income'}`}>
              {mode === 'demo' ? 'DEMONSTRAÇÃO' : 'MFA Ativo (AAL2)'}
            </span>
          </div>
        </header>

        <main id="main-content" className="page-content">
          {supabasePaused && (
            <div className="alert alert-warning" role="alert">
              <div>
                <strong>Banco Supabase possivelmente pausado por inatividade (7 dias).</strong>{' '}
                Acesse o painel do Supabase e clique em <em>Restore project</em> para reativar sem
                perda de dados.
              </div>
            </div>
          )}

          {notice && (
            <div className={`alert alert-${notice.type || 'info'}`} role="status">
              <div style={{ flex: 1 }}>{notice.message}</div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setNotice(null)}
                aria-label="Dispensar aviso"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {children}
        </main>
      </div>
    </div>
  );
}
