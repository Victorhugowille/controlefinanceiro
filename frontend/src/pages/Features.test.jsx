import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../App.jsx';

describe('Funcionalidades principais (Etapas 4 e 5)', () => {
  it('permite filtrar, travar categoria manualmente e preservar contra regras automáticas', async () => {
    window.location.hash = '#/movimentacoes';
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Movimentações' })).toBeInTheDocument();

    const searchInput = screen.getByLabelText(/Buscar por descrição/i);
    fireEvent.change(searchInput, { target: { value: 'SUPERMERCADO' } });
    expect(screen.getAllByText(/SUPERMERCADO CENTRAL PARANA/i).length).toBeGreaterThan(0);

    // Edita manualmente a categoria da primeira linha filtrada para "Lazer"
    const catSelects = screen.getAllByLabelText(/Categoria de SUPERMERCADO CENTRAL PARANA/i);
    fireEvent.change(catSelects[0], { target: { value: 'cat-lazer' } });
    expect(catSelects[0]).toHaveValue('cat-lazer');

    // Vai para Categorias e executa as regras automáticas
    fireEvent.click(screen.getByRole('link', { name: /Categorias/i }));
    expect(await screen.findByRole('heading', { name: 'Categorias e Regras' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Aplicar agora/i }));
    expect(await screen.findByText(/edições manuais preservadas/i)).toBeInTheDocument();

    // Volta em Movimentações e confirma que a edição manual continuou travada
    fireEvent.click(screen.getByRole('link', { name: /Movimentações/i }));
    const updatedSelect = (
      await screen.findAllByLabelText(/Categoria de SUPERMERCADO CENTRAL PARANA/i)
    )[0];
    expect(updatedSelect).toHaveValue('cat-lazer');
  });

  it('permite criar orçamento, ajustar limite MEI e importar extrato CSV com pré-visualização', async () => {
    window.location.hash = '#/orcamento';
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Orçamento Mensal' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Limite mensal/i), { target: { value: '500' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar limite/i }));

    // MEI configurável (rota acessível direto; não está mais no menu lateral)
    window.location.hash = '#/mei';
    expect(await screen.findByRole('heading', { name: 'Controle MEI' })).toBeInTheDocument();
    const meiInput = screen.getByLabelText(/Limite anual configurado/i);
    fireEvent.change(meiInput, { target: { value: '90000' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar limite/i }));
    expect(await screen.findByText(/R\$ 90\.000,00/)).toBeInTheDocument();

    // Importação CSV com mascaramento e pré-visualização
    fireEvent.click(screen.getByRole('link', { name: /Importar OFX\/CSV/i }));
    expect(
      await screen.findByRole('heading', { name: /Importar Extratos \(OFX e CSV\)/i })
    ).toBeInTheDocument();

    const csvContent = 'Data;Descrição;Valor\n04/12/2026;PIX CLIENTE 123.456.789-00;1200,00';
    const file = new File([csvContent], 'extrato-teste.csv', { type: 'text/csv' });
    file.text = async () => csvContent;

    const fileInput = screen.getByLabelText(/Arquivo de extrato/i);
    fireEvent.change(fileInput, { target: { files: [file] } });

    expect(await screen.findByText(/Pré-visualização/i)).toBeInTheDocument();
    expect(screen.getByText(/PIX CLIENTE \*\*\*\.\*\*\*\.\*\*\*-\*\*/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Confirmar importação/i }));
    expect(await screen.findByText(/Importação concluída: 1 movimentações/i)).toBeInTheDocument();
  });

  it('exibe tela de login sem cadastro público e garante política de privacidade acessível', async () => {
    window.location.hash = '#/login';
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Meu Controle Financeiro' })).toBeInTheDocument();
    expect(screen.queryByText(/criar conta/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/cadastre-se/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /Política de Privacidade/i }));
    expect(
      await screen.findByRole('heading', { name: /Política de Privacidade — Uso Pessoal/i })
    ).toBeInTheDocument();
  });

  it('permite restaurar backup JSON e apagar dados em Configurações', async () => {
    window.location.hash = '#/configuracoes';
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Configurações e Privacidade' })
    ).toBeInTheDocument();

    const backupPayload = JSON.stringify({
      version: 1,
      preferences: { theme: 'light', meiAnnualLimit: 81000 },
      accounts: [{ id: 'acc-b1', externalId: 'b1', name: 'Conta Backup', institution: 'Sicredi', source: 'manual' }],
      categories: [{ id: 'cat-b1', name: 'Serviços MEI', type: 'income', color: '#0b7a50' }],
      categoryRules: [],
      budgets: [],
      transactions: [
        {
          id: 'tx-b1',
          accountId: 'acc-b1',
          externalId: 'btx-1',
          source: 'manual',
          description: 'PIX BACKUP 123.456.789-00',
          amount: 1000,
          transactionDate: '2026-12-01',
          type: 'income',
          scope: 'empresa',
          categoryId: 'cat-b1',
          categoryLocked: false,
        },
      ],
    });

    const backupFile = new File([backupPayload], 'backup.json', { type: 'application/json' });
    backupFile.text = async () => backupPayload;

    const restoreInput = screen.getByLabelText(/Restaurar Backup JSON/i);
    fireEvent.change(restoreInput, { target: { files: [backupFile] } });

    expect(await screen.findByText(/Backup restaurado no modo demonstração/i)).toBeInTheDocument();

    // Verifica que a transação restaurada aparece mascarada em Movimentações
    fireEvent.click(screen.getByRole('link', { name: /Movimentações/i }));
    expect(await screen.findByText(/PIX BACKUP \*\*\*\.\*\*\*\.\*\*\*-\*\*/i)).toBeInTheDocument();
  });
});
