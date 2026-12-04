import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from './App.jsx';

describe('App em Modo Demonstração', () => {
  it('exibe aviso DEMONSTRAÇÃO, KPIs e permite navegar entre páginas', async () => {
    window.location.hash = '#/dashboard';
    render(<App />);

    expect(await screen.findByText(/MODO DEMONSTRAÇÃO/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByText('Entradas')).toBeInTheDocument();
    expect(screen.getByText('Saídas')).toBeInTheDocument();
    expect(screen.getByText('Saldo líquido')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /MEI/i }));
    expect(await screen.findByRole('heading', { name: 'Controle MEI' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Limite anual configurado/i)).toHaveValue(81000);
  });
});
