import { describe, expect, test, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SopladoPlugin from './SopladoPlugin';
import React from 'react';
import { Rol } from '../../types';

// ResizeObserver mock
global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Mocks
vi.mock('../../context/AuthContext', () => ({
    useAuth: () => ({
        user: { id: 'admin1', rol: Rol.ADMINISTRADOR }
    })
}));

let mockDataStore: any = {};

vi.mock('../../hooks/useDataStore', () => ({
    useDataStore: () => mockDataStore
}));

describe('SopladoPlugin Interface', () => {
    beforeEach(() => {
        mockDataStore = {
            preformas: Object.freeze([]),
            moldes: Object.freeze([{ id: 'm1', nombre: 'BIDON 20L', litros: 20, stockActual: 150 }]),
            produccionSoplado: Object.freeze([
                { id: 'p1', cantidadProducida: 50, fecha: '2026-04-10', moldeId: 'm1', merma: 0 },
                { id: 'p2', cantidadProducida: 100, fecha: '2026-04-11', moldeId: 'm1', merma: 0 }
            ]),
            entregasSoplado: Object.freeze([
                { id: 'e1', cantidad: 30, fecha: '2026-04-10T12:00:00Z', moldeId: 'm1', destino: 'PLANTA' },
                { id: 'e2', cantidad: 20, fecha: '2026-04-15T12:00:00Z', moldeId: 'm1', destino: 'PLANTA' }
            ]),
            productos: Object.freeze([{ id: 'prod1', nombre: 'DESCARTABLE 20L', tipo: 'Descartable', litros: 20 }]),
            clientes: Object.freeze([]),
            insumosSoplado: Object.freeze([]),
            addPreforma: vi.fn(), 
            updatePreforma: vi.fn(), 
            deletePreforma: vi.fn(),
            addMolde: vi.fn(), 
            updateMolde: vi.fn(), 
            deleteMolde: vi.fn(),
            addInsumoSoplado: vi.fn(), 
            updateInsumoSoplado: vi.fn(), 
            deleteInsumoSoplado: vi.fn(),
            addProduccionSoplado: vi.fn(), 
            updateProduccionSoplado: vi.fn(), 
            deleteProduccionSoplado: vi.fn(),
            addEntregaSoplado: vi.fn(), 
            updateEntregaSoplado: vi.fn(), 
            deleteEntregaSoplado: vi.fn(),
            empresaSettings: Object.freeze({ sopladoConfig: { integratedWithPlant: true } })
        };
    });

    test('renders Soplado tabs correctly', () => {
        render(<SopladoPlugin />);
        expect(screen.getByText('Soplado de Bidones')).toBeDefined();
        expect(screen.getByText('Dashboard')).toBeDefined();
        expect(screen.getByText('Producción')).toBeDefined();
        expect(screen.getByText('Logística')).toBeDefined();
    });

    test('shows Dashboard metrics and correct historical values', () => {
        render(<SopladoPlugin />);
        
        // Verifica que estemos en la pestaña predeterminada: 'dashboard'
        // El total histórico producido debe ser 50 + 100 = 150
        expect(screen.getByText(/Total Producido \(Histórico\)/i)).toBeDefined();
        // Hay dos elementos con '150' (uno en total y otro en el stock del molde del mock)
        expect(screen.getAllByText('150').length).toBeGreaterThan(0); 

        // El total histórico entregado debe ser 30 + 20 = 50
        expect(screen.getByText(/Total Entregado/i)).toBeDefined();
        expect(screen.getAllByText('50').length).toBeGreaterThan(0);

        // El stock actual del molde
        expect(screen.getByText(/Stock Soplado Actual \(Terminados\)/i)).toBeDefined();
        // Hay un molde de 20L. produccion (50+100=150) - entregas (30+20=50) = 100 de stock dinamico final
        expect(screen.getByText('BIDON 20L')).toBeDefined();
        expect(screen.getAllByText('100').length).toBeGreaterThan(0);

        // Check if cards for Insumos Asociados is rendered correctly based on frozen mock memory
        expect(screen.getByText(/Stock Insumos Asociados/i)).toBeDefined();
    });

    test('shows producto destino selector when PLANTA is selected in Entrega', () => {
        render(<SopladoPlugin />);
        
        // Entrar a Logistica
        fireEvent.click(screen.getByText('Logística'));

        // Hacer click en "+ Registrar Entrega"
        fireEvent.click(screen.getByRole('button', { name: /Registrar Entrega/i }));

        // Por defecto debería estar seleccionado PLANTA y mostrar el AppSelect asociado
        const selectorDestino = screen.getByText(/Asociar a Producto/i);
        expect(selectorDestino).toBeDefined();

        // Hacer click en el input para abrir el dropdown del SearchableSelect
        const selectInput = screen.getByDisplayValue('Seleccione producto a impactar...');
        fireEvent.click(selectInput);

        // Chequear que las opciones del AppSelect carguen productos internos
        expect(screen.getByText(/DESCARTABLE 20L/i)).toBeDefined();
    });

    test('Logística and Producción tabs render correctly without fatal errors over strictly frozen state', () => {
        // Enforce navigation test strictly
        render(<SopladoPlugin />);
        
        // 1. Initial should be Dashboard
        expect(screen.getByText(/Evolución de Salidas \(Diario\)/i)).toBeDefined();

        // 2. Click Producción and verify it renders without crashing (must contain Producción Diaria)
        fireEvent.click(screen.getByText('Producción'));
        expect(screen.getByText(/Producción Diaria/i)).toBeDefined();

        // 3. Click Logística and verify it renders without crashing (must contain Entregas y Salidas)
        fireEvent.click(screen.getByText('Logística'));
        expect(screen.getByText(/Entregas y Salidas/i)).toBeDefined();
    });
});
