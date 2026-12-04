import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, ShieldCheck, Wallet } from 'lucide-react';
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
            <div className="brand-subtitle">Acesso privado com MFA obrigatório</div>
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
            {loading ? 'Entrando...' : 'Entrar com senha e MFA'}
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

export function MfaEnrollPage() {
  const { session, evaluateSessionSecurity, signOut } = useFinance();
  const navigate = useNavigate();
  const [factorId, setFactorId] = useState(null);
  const [qrCode, setQrCode] = useState('');
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const enrollStartedRef = useRef(false);

  useEffect(() => {
    if (!supabase || enrollStartedRef.current) return;
    // Evita duplo enroll no StrictMode (efeitos executados duas vezes em desenvolvimento).
    enrollStartedRef.current = true;
    supabase.auth.mfa
      .enroll({ factorType: 'totp', friendlyName: 'Autenticador Principal' })
      .then(({ data, error: enrollErr }) => {
        if (enrollErr) {
          setError('Não foi possível iniciar o cadastro do MFA.');
          return;
        }
        setFactorId(data.id);
        setQrCode(data.totp.qr_code);
        setSecret(data.totp.secret);
      });
  }, []);

  const handleConfirm = async (e) => {
    e.preventDefault();
    setError('');
    if (!factorId || !supabase) return;

    const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({ factorId });
    if (chErr) {
      setError('Falha ao iniciar desafio TOTP.');
      return;
    }

    const { error: verErr } = await supabase.auth.mfa.verify({
      factorId,
      challengeId: challenge.id,
      code: code.trim(),
    });
    if (verErr) {
      setError('Código inválido. Confira o horário do dispositivo e tente novamente.');
      return;
    }

    await evaluateSessionSecurity(session);
    navigate('/dashboard');
  };

  return (
    <div className="auth-page">
      <main className="auth-card">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.15rem' }}>Configurar MFA (TOTP)</h1>
            <div className="brand-subtitle">Obrigatório para acessar o banco (AAL2)</div>
          </div>
        </div>

        <p className="card-subtitle">
          Escaneie o QR Code no seu aplicativo autenticador e digite o código de 6 dígitos.
        </p>

        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}

        {qrCode && (
          <div style={{ textAlign: 'center' }}>
            <img
              src={qrCode}
              alt="QR Code para autenticação TOTP"
              style={{ width: 190, height: 190, borderRadius: 12, background: '#fff', padding: 8 }}
            />
            {secret && (
              <p className="card-subtitle" style={{ marginTop: '0.5rem' }}>
                Chave manual: <code>{secret}</code>
              </p>
            )}
          </div>
        )}

        <form onSubmit={handleConfirm} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div className="field-group">
            <label className="field-label" htmlFor="enroll-code">
              Código de 6 dígitos
            </label>
            <input
              id="enroll-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              className="input tabular-nums"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={!factorId}>
            Ativar MFA e entrar
          </button>
          <button type="button" className="btn" onClick={signOut}>
            Cancelar e sair
          </button>
        </form>
      </main>
    </div>
  );
}

export function MfaVerifyPage() {
  const { session, evaluateSessionSecurity, signOut } = useFinance();
  const navigate = useNavigate();
  const [factorId, setFactorId] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.mfa.listFactors().then(({ data, error: listErr }) => {
      if (listErr) {
        setError('Erro ao carregar fatores MFA.');
        return;
      }
      const verified = (data?.totp || []).find((f) => f.status === 'verified');
      if (!verified) {
        navigate('/mfa-enroll');
        return;
      }
      setFactorId(verified.id);
    });
  }, [navigate]);

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');
    if (!factorId || !supabase) return;

    const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({ factorId });
    if (chErr) {
      setError('Falha ao iniciar desafio TOTP.');
      return;
    }

    const { error: verErr } = await supabase.auth.mfa.verify({
      factorId,
      challengeId: challenge.id,
      code: code.trim(),
    });
    if (verErr) {
      setError('Código TOTP inválido.');
      return;
    }

    await evaluateSessionSecurity(session);
    navigate('/dashboard');
  };

  return (
    <div className="auth-page">
      <main className="auth-card">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.15rem' }}>Verificação em 2 Etapas</h1>
            <div className="brand-subtitle">Confirme seu código TOTP para liberar acesso</div>
          </div>
        </div>

        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleVerify} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div className="field-group">
            <label className="field-label" htmlFor="verify-code">
              Código do autenticador
            </label>
            <input
              id="verify-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              className="input tabular-nums"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={!factorId}>
            Verificar e acessar painel
          </button>
          <button type="button" className="btn" onClick={signOut}>
            Sair
          </button>
        </form>
      </main>
    </div>
  );
}
