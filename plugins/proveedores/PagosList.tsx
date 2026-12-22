import React, { useState, useMemo } from 'react';
import { Plus } from 'lucide-react';
import { useDataStore } from '../../hooks/useDataStore';
import { Button, Card } from '../../src/shared/ui';
import { formatCurrency } from '../../src/shared/utils/format';
import { PagoProveedorModal } from './PagoProveedorModal';
import { formatFacturaNumber } from './FacturasList';
import dv from '../../src/shared/ui/DataView.module.css';

export const PagosList: React.FC = () => {
    const { pagosProveedor, facturasProveedor, proveedores } = useDataStore();
    const [isModalOpen, setIsModalOpen] = useState(false);

    const sortedPagos = useMemo(
        () => [...pagosProveedor].sort((a, b) => b.fecha.localeCompare(a.fecha)),
        [pagosProveedor]
    );

    return (
        <div className={dv.container}>
            <div className={dv.headerRow}>
                <h3 className={dv.title} style={{ fontSize: 'var(--text-lg)' }}>Pagos Emitidos</h3>
                <Button onClick={() => setIsModalOpen(true)}>
                    <Plus size={15} /> Registrar Pago
                </Button>
            </div>

            <Card compact>
                <div className={dv.tableWrap}>
                    <table className={dv.table}>
                        <thead>
                            <tr>
                                <th>Fecha</th>
                                <th>Proveedor</th>
                                <th>Factura</th>
                                <th className={dv.right}>Importe</th>
                                <th>Método</th>
                            </tr>
                        </thead>
                        <tbody>
                            {sortedPagos.map((p) => {
                                const prov = proveedores.find((pr) => pr.id === p.proveedorId);
                                const fac = facturasProveedor.find((f) => f.id === p.facturaProveedorId);
                                return (
                                    <tr key={p.id}>
                                        <td className={dv.mono}>{p.fecha}</td>
                                        <td className={dv.primaryCell}>{prov?.nombre || 'Desconocido'}</td>
                                        <td className={dv.mono}>{fac ? formatFacturaNumber(fac) : 'A Cuenta / Adelanto'}</td>
                                        <td className={`${dv.num} ${dv.numSuccess}`}>{formatCurrency(p.monto)}</td>
                                        <td>
                                            <span className={`${dv.badge} ${dv.badgeMuted}`}>{p.metodo}</span>
                                        </td>
                                    </tr>
                                );
                            })}
                            {sortedPagos.length === 0 && (
                                <tr>
                                    <td colSpan={5} className={dv.empty}>
                                        No hay pagos emitidos.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            <PagoProveedorModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
        </div>
    );
};

export default PagosList;
