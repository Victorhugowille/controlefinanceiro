import { HashRouter, Route, Routes } from 'react-router-dom';

function HomePlaceholder() {
  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem' }}>
      <h1>Meu Controle Financeiro</h1>
      <p>Estrutura inicial configurada.</p>
    </main>
  );
}

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="*" element={<HomePlaceholder />} />
      </Routes>
    </HashRouter>
  );
}
