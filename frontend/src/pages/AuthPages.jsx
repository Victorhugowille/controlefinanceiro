import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, Wallet } from 'lucide-react';
import { useFinance } from '../context/FinanceContext.jsx';
import { isSupabaseConfigured, isSupabasePausedError, supabase } from '../lib/supabaseClient.js';

export function LoginPage() {
  const { enterDemoMode, evaluateSessionSecurity } = useFinance();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    if (!isSupabaseConfigured || !supabase) {
      setError('Supabase não configurado neste ambiente. Utilize o Modo Demonstração.');
      return;
    }

    setLoading(true);
    try {
      const { data, error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInErr) {
        if (isSupabasePausedError(signInErr)) {
          setError(
            'Não foi possível conectar ao Supabase. Se o projeto ficou 7 dias sem uso, reative-o no painel do Supabase.'
          );
        } else {
          setError('Credenciais inválidas ou acesso não autorizado.');
        }
        return;
      }
      await evaluateSessionSecurity(data.session);
      navigate('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = () => {
    enterDemoMode();
    navigate('/dashboard');
  };

  return (
    <div className="auth-page">
      <main className="auth-card">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            <Wallet size={20} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.2rem' }}>Meu Controle Financeiro</h1>
            <div className="brand-subtitle">Acesso privado com e-mail e senha</div>
          </div>
        </div>

        <p className="card-subtitle">
          Cadastro público desativado. Entre com o usuário único autorizado ou explore o painel em
          modo demonstração.
        </p>

        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="field-group">
            <label className="field-label" htmlFor="login-email">
              E-mail
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="username"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="login-password">
              Senha
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={loading}>
            <KeyRound size={16} />
            {loading ? 'Entrando...' : 'Entrar'}
          </button>
        </form>

        <hr style={{ border: 'none', borderTop: '1px solid var(--border-subtle)', width: '100%' }} />

        <button type="button" className="btn" onClick={handleDemo}>
          Explorar em Modo Demonstração (dados fictícios)
        </button>

        <div style={{ textAlign: 'center', fontSize: '0.82rem' }}>
          <Link to="/privacidade">Política de Privacidade (LGPD)</Link>
        </div>
      </main>
    </div>
  );
}
