import React from 'react';
import { Wallet } from 'lucide-react';
import { AppPlugin } from '../types';
import { Rol } from '../../types';

const proveedoresPlugin: AppPlugin = {
  id: 'proveedores',
  name: 'Proveedores & Compras',
  label: 'Proveedores',
  description: 'Ecosistema de Proveedores y compras secundarias con inyección de movimientos en caja.',
  icon: <Wallet size={18} strokeWidth={1.75} />,
  roles: [Rol.ADMINISTRADOR],
  defaultEnabled: false,
  loadComponent: () => import('./ProveedoresPlugin'),
  loadSettingsComponent: () =>
    import('./ProveedoresSettings').then(m => ({ default: m.ProveedoresSettings })),
  getCajaMovements: (dataStore: any) => {
    if (!dataStore || !dataStore.pagosProveedor) return [];
    return dataStore.pagosProveedor.map((p: any) => {
      const proveedorStr = dataStore.proveedores?.find((pr: any) => pr.id === p.proveedorId)?.nombre || 'Proveedor';
      return {
        id: p.id,
        fecha: p.fecha,
        type: 'gasto',
        concepto: `${proveedorStr} - Pago a Proveedor${p.observaciones ? ': ' + p.observaciones : ''}`,
        pagos: [{ metodo: p.metodo, monto: p.monto }],
        total: p.monto,
        original: p,
      };
    });
  },
};

export default proveedoresPlugin;
