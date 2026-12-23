import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import RemitoForm from './RemitoForm';
import React from 'react';
import { Rol, TipoVendedor, EstadoCliente, EstadoProducto } from '../types';

vi.mock('../context/NotificationContext', () => ({
  useNotification: () => ({
    showNotification: vi.fn(),
  }),
}));

const mockCurrentUser = {
  id: 'user1',
  nombre: 'Vendedor 1',
  rol: Rol.REPARTIDOR,
  email: 'v1@test.com',
} as any;

const mockClientes = [
  { id: 'c1', nombre: 'Cliente 1', estado: EstadoCliente.ACTIVO, sucursales: [] },
  {
    id: 'c2',
    nombre: 'Cliente 2',
    estado: EstadoCliente.ACTIVO,
    sucursales: [
      { id: 's1', nombre: 'Sucursal 1', direccion: '' },
      { id: 's2', nombre: 'Sucursal 2', direccion: '' },
    ],
  },
] as any[];

const mockVendedores = [
  { id: 'user1', nombre: 'Vendedor 1', tipo: TipoVendedor.INTERNO },
  { id: 'v2', nombre: 'Vendedor 2', tipo: TipoVendedor.EXTERNO },
] as any[];

const mockProductos = [
  { id: 'p1', nombre: 'Bidon 20L', estado: EstadoProducto.ACTIVO, precio: 1000 },
] as any[];

describe('RemitoForm', () => {
  const defaultProps = {
    remito: { movimientos: [{ productoId: '', entregados: 0, recibidos: 0 }] },
    clientes: mockClientes,
    vendedores: mockVendedores,
    productos: mockProductos,
    currentUser: mockCurrentUser,
    onSave: vi.fn(),
    onAddCliente: vi.fn(),
    onClose: vi.fn(),
    remitos: [],
    registrosPago: [],
    causasRecambio: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1200 });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('focuses sucursal-select when client has multiple branches', async () => {
    const { container } = render(
      <RemitoForm {...defaultProps} remito={{ ...defaultProps.remito, clienteId: 'c2' }} />
    );

    const sucursalSelect = container.querySelector('#sucursal-select');
    expect(sucursalSelect).not.toBeNull();

    await waitFor(() => {
      expect(document.activeElement).toBe(sucursalSelect);
    });
  });

  it('focuses entregados-input-0 directly when habitual product is already selected', async () => {
    const { container } = render(
      <RemitoForm
        {...defaultProps}
        remito={{
          clienteId: 'c1',
          movimientos: [{ productoId: 'p1', entregados: 0, recibidos: 0 }],
        }}
      />
    );

    const entregadosInput = container.querySelector('#entregados-input-0');
    expect(entregadosInput).not.toBeNull();

    await waitFor(() => {
      expect(document.activeElement).toBe(entregadosInput);
    });
  });
});
