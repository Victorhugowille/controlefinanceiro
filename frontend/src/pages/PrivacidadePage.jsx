import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell.jsx';
import { useFinance } from '../context/FinanceContext.jsx';
import { CONTACT_EMAIL } from '../lib/supabaseClient.js';

export default function PrivacidadePage() {
  const { mode } = useFinance();
  const isInsidePanel = mode === 'authenticated' || mode === 'demo';

  const content = (
    <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <header>
        <h2 className="card-title">Política de Privacidade — Uso Pessoal (Lei nº 13.709/2018)</h2>
        <p className="card-subtitle">
          Texto em linguagem simples explicando quais dados são tratados e como você os controla.
        </p>
      </header>

      <section>
        <h3 className="card-title">1. Finalidade e Minimização</h3>
        <p>
          Este painel é de uso estritamente pessoal para acompanhar entradas, saídas, orçamento e
          faturamento anual MEI da sua conta Sicredi PJ. Armazenamos apenas os campos essenciais
          (data, descrição minimizada, valor, categoria, enquadramento e conta), sem guardar o
          retorno bruto completo da API bancária.
        </p>
        <p>
          CPF, CNPJ e chaves Pix (e-mail, telefone e chave aleatória) eventualmente presentes em
          descrições de transferências/Pix são mascarados antes de persistir e exibir.
        </p>
      </section>

      <section>
        <h3 className="card-title">2. Base Legal Proposta</h3>
        <p>
          Uso estritamente particular (art. 4º, I, da LGPD quando aplicável a fins exclusivamente
          particulares) e, no tocante à organização contábil/fiscal do MEI e eventual tratamento
          incidental de dados de terceiros em comprovantes, legítimo interesse e cumprimento de
          obrigação regulatória/fiscal (art. 7º, II e IX, sujeito a validação jurídica se o escopo
          mudar).
        </p>
      </section>

      <section>
        <h3 className="card-title">3. Fornecedores e Transferência Internacional</h3>
        <ul>
          <li>
            <strong>Supabase:</strong> Banco PostgreSQL e Autenticação (preferencialmente na região{' '}
            <code>sa-east-1</code> — São Paulo, Brasil).
          </li>
          <li>
            <strong>Cloudflare Workers:</strong> Backend intermediário para sincronização segura
            (processamento em borda global — envolve transferência internacional de metadados de
            requisição e payload transitório em TLS).
          </li>
          <li>
            <strong>GitHub Pages:</strong> Hospedagem estática da interface pública (sem dados
            financeiros sem autenticação).
          </li>
          <li>
            <strong>Meu Pluggy:</strong> Agregação Open Finance pessoal autorizada por você.
          </li>
        </ul>
        <p>
          Não utilizamos rastreadores, cookies de publicidade, Google Analytics ou scripts de
          terceiros.
        </p>
      </section>

      <section>
        <h3 className="card-title">4. Retenção e Seus Direitos</h3>
        <p>
          Os dados permanecem armazenados enquanto você mantiver sua conta ativa. Na página{' '}
          <strong>Configurações</strong>, você pode exportar tudo em CSV ou JSON, corrigir
          classificações, apagar integralmente seus dados financeiros ou revogar o consentimento
          bancário diretamente em{' '}
          <a href="https://meu.pluggy.ai" target="_blank" rel="noopener noreferrer">
            meu.pluggy.ai
          </a>
          .
        </p>
        <p>
          Contato do controlador: <code>{CONTACT_EMAIL}</code>
        </p>
      </section>

      {!isInsidePanel && (
        <div>
          <Link to="/login" className="btn btn-primary">
            Voltar para o login
          </Link>
        </div>
      )}
    </article>
  );

  if (isInsidePanel) {
    return <AppShell title="Privacidade e Proteção de Dados (LGPD)">{content}</AppShell>;
  }

  return (
    <div className="auth-page">
      <main style={{ width: '100%', maxWidth: 760 }}>{content}</main>
    </div>
  );
}
