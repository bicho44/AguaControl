import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { BottomNav } from './BottomNav';
import { Rol, TipoVendedor, Usuario } from '../../../types';

const makeUser = (rol: Rol, tipo: TipoVendedor = TipoVendedor.INTERNO): Usuario => ({
  id: 'u1',
  nombre: 'Test',
  email: 'test@example.com',
  rol,
  tipo,
});

describe('shared/ui/BottomNav', () => {
  it('renders mobile shortcuts for internal repartidor and marks active route', () => {
    const onOpenMenu = vi.fn();
    render(
      <MemoryRouter>
        <BottomNav currentView="remitos" currentUser={makeUser(Rol.REPARTIDOR)} onOpenMenu={onOpenMenu} />
      </MemoryRouter>
    );

    const remitosLink = screen.getByRole('link', { name: /remitos/i });
    expect(remitosLink).toHaveAttribute('href', '/remitos');
    expect(remitosLink).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /clientes/i })).toHaveAttribute('href', '/clientes');

    fireEvent.click(screen.getByRole('button', { name: /abrir menú completo/i }));
    expect(onOpenMenu).toHaveBeenCalledTimes(1);
  });

  it('shows admin Caja shortcut', () => {
    render(
      <MemoryRouter>
        <BottomNav currentView="dashboard" currentUser={makeUser(Rol.ADMINISTRADOR)} onOpenMenu={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: /caja/i })).toHaveAttribute('href', '/caja');
  });

  it('hides Remitos and Clientes for external repartidor', () => {
    render(
      <MemoryRouter>
        <BottomNav
          currentView="dashboard"
          currentUser={makeUser(Rol.REPARTIDOR, TipoVendedor.EXTERNO)}
          onOpenMenu={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.queryByRole('link', { name: /remitos/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /clientes/i })).toBeNull();
    expect(screen.getByRole('link', { name: /perfil/i })).toHaveAttribute('href', '/perfil');
  });
});
