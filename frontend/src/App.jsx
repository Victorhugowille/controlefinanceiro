import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { FinanceProvider, useFinance } from './context/FinanceContext.jsx';
import { LoginPage } from './pages/AuthPages.jsx';
import CategoriasPage from './pages/CategoriasPage.jsx';
import ConfiguracoesPage from './pages/ConfiguracoesPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import ImportarPage from './pages/ImportarPage.jsx';
import MeiPage from './pages/MeiPage.jsx';
import MovimentacoesPage from './pages/MovimentacoesPage.jsx';
import OrcamentoPage from './pages/OrcamentoPage.jsx';
import PrivacidadePage from './pages/PrivacidadePage.jsx';

function ProtectedRoute({ children }) {
  const { mode } = useFinance();
  if (mode === 'loading') {
    return (
      <div className="auth-page">
        <div className="auth-card">Carregando contexto de segurança...</div>
      </div>
    );
  }
  if (mode === 'unauthenticated') return <Navigate to="/login" replace />;
  return children;
}

function AppRoutes() {
  const { mode } = useFinance();

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/movimentacoes"
        element={
          <ProtectedRoute>
            <MovimentacoesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/categorias"
        element={
          <ProtectedRoute>
            <CategoriasPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/orcamento"
        element={
          <ProtectedRoute>
            <OrcamentoPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/mei"
        element={
          <ProtectedRoute>
            <MeiPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/importar"
        element={
          <ProtectedRoute>
            <ImportarPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/configuracoes"
        element={
          <ProtectedRoute>
            <ConfiguracoesPage />
          </ProtectedRoute>
        }
      />
      <Route path="/privacidade" element={<PrivacidadePage />} />
      <Route
        path="*"
        element={
          <Navigate
            to={mode === 'demo' || mode === 'authenticated' ? '/dashboard' : '/login'}
            replace
          />
        }
      />
    </Routes>
  );
}

export default function App() {
  return (
    <FinanceProvider>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </FinanceProvider>
  );
}
