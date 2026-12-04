import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from './App.jsx';

describe('App', () => {
  it('renderiza o título principal da aplicação', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /meu controle financeiro/i })).toBeInTheDocument();
  });
});
