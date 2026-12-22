import React, { useState, useEffect, useMemo } from 'react';
import { useDataStore } from '../../hooks/useDataStore';
import { Button, Input, Select } from '../../src/shared/ui';
import SearchableSelect from '../../components/SearchableSelect';
import Modal from '../../components/Modal';
import { PagoProveedor, EstadoFacturaProveedor, MetodoPago } from '../../types';
import { collection, doc, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { useNotification } from '../../context/NotificationContext';
import { getLocalDateString } from '../../utils/dateUtils';
import { formatCurrency } from '../../src/shared/utils/format';
import { formatFacturaNumber } from './FacturasList';
import dv from '../../src/shared/ui/DataView.module.css';

interface PagoProveedorModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialProveedorId?: string;
    initialFacturaId?: string;
}

export const PagoProveedorModal: React.FC<PagoProveedorModalProps> = ({
    isOpen,
    onClose,
    initialProveedorId,
    initialFacturaId,
}) => {
    const { facturasProveedor, proveedores } = useDataStore();
    const { showNotification } = useNotification();
    const [formData, setFormData] = useState<Partial<PagoProveedor>>({
        proveedorId: '',
        facturaProveedorId: '',
        monto: 0,
        fecha: getLocalDateString(new Date()),
        metodo: MetodoPago.EFECTIVO,
        observaciones: '',
    });
    const [afectarCaja, setAfectarCaja] = useState(true);

    useEffect(() => {
        if (isOpen) {
            setFormData({
                proveedorId: initialProveedorId || '',
                facturaProveedorId: initialFacturaId || '',
                monto: 0,
                fecha: getLocalDateString(new Date()),
                metodo: MetodoPago.EFECTIVO,
                observaciones: '',
            });
            setAfectarCaja(true);

            if (initialFacturaId) {
                const fac = facturasProveedor.find((f) => f.id === initialFacturaId);
                if (fac) {
                    setFormData((prev) => ({
                        ...prev,
                        proveedorId: fac.proveedorId,
                        monto: fac.saldoPagar || 0,
                    }));
                }
            }
        }
    }, [isOpen, initialFacturaId, initialProveedorId, facturasProveedor]);

    const proveedoresOptions = useMemo(() => {
        const sortedProveedores = [...proveedores].sort((a, b) =>
            a.nombre.toLowerCase().localeCompare(b.nombre.toLowerCase())
        );
        return [
            { value: '', label: 'Seleccionar...' },
            ...sortedProveedores.map((p) => ({ value: p.id, label: p.nombre })),
        ];
    }, [proveedores]);

    const facturasOptions = useMemo(() => {
        if (!formData.proveedorId) return [{ value: '', label: 'Seleccione un proveedor primero' }];
        const facs = facturasProveedor.filter(
            (f) =>
                f.proveedorId === formData.proveedorId &&
                (f.estado === EstadoFacturaProveedor.PENDIENTE ||
                    f.estado === EstadoFacturaProveedor.PAGADO_PARCIAL)
        );
        return [
            { value: '', label: 'Adelanto / A cuenta...' },
            ...facs.map((f) => ({
                value: f.id,
                label: `${formatFacturaNumber(f)} (Saldo: ${formatCurrency(f.saldoPagar || 0)})`,
            })),
        ];
    }, [formData.proveedorId, facturasProveedor]);

    const handleFacturaChange = (facId: string) => {
        const fac = facturasProveedor.find((f) => f.id === facId);
        setFormData((prev) => ({
            ...prev,
            facturaProveedorId: facId,
            monto: fac ? fac.saldoPagar : prev.monto,
        }));
    };

    const handleSave = async () => {
        if (!formData.proveedorId || !formData.monto) {
            showNotification('Proveedor y monto son obligatorios', 'error');
            return;
        }

        try {
            const batch = writeBatch(db);

            const pagoRef = doc(collection(db, 'pagos_proveedor'));
            batch.set(pagoRef, formData);

            const prov = proveedores.find((p) => p.id === formData.proveedorId);
            const fac = facturasProveedor.find((f) => f.id === formData.facturaProveedorId);

            if (afectarCaja) {
                const gastoRef = doc(collection(db, 'gastos'));
                const provName = prov ? prov.nombre : 'Desconocido';
                const facNumber = fac ? formatFacturaNumber(fac) : 'Adelanto';

                batch.set(gastoRef, {
                    fecha: formData.fecha,
                    concepto: `Pago a Proveedor: ${provName} (Fac: ${facNumber})`,
                    pagos: [{ monto: formData.monto, metodo: formData.metodo }],
                    observaciones: formData.observaciones || '',
                });
            }

            if (formData.facturaProveedorId && fac) {
                const newSaldo = (fac.saldoPagar || 0) - (formData.monto || 0);
                let newEstado = fac.estado;
                if (newSaldo <= 0) {
                    newEstado = EstadoFacturaProveedor.PAGADO;
                } else if ((formData.monto || 0) > 0) {
                    newEstado = EstadoFacturaProveedor.PAGADO_PARCIAL;
                }

                const facRef = doc(db, 'facturas_proveedor', fac.id);
                batch.update(facRef, {
                    saldoPagar: Math.max(0, newSaldo),
                    estado: newEstado,
                });
            }

            await batch.commit();
            showNotification('Pago registrado con éxito', 'success');
            onClose();
        } catch (e) {
            console.error(e);
            showNotification('Error al registrar pago', 'error');
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Registrar Pago a Proveedor">
            <div className={dv.form}>
                <SearchableSelect
                    label="Proveedor *"
                    options={proveedoresOptions}
                    value={formData.proveedorId || ''}
                    onChange={(v) => setFormData({ ...formData, proveedorId: v })}
                />

                <SearchableSelect
                    label="Asignar a Factura"
                    options={facturasOptions}
                    value={formData.facturaProveedorId || ''}
                    onChange={handleFacturaChange}
                />

                <div className={dv.grid2}>
                    <Input
                        label="Monto ($) *"
                        type="number"
                        step="0.01"
                        value={formData.monto || ''}
                        onChange={(e) => setFormData({ ...formData, monto: parseFloat(e.target.value) || 0 })}
                    />
                    <Select
                        label="Método de Pago"
                        value={formData.metodo as string}
                        onChange={(e) => setFormData({ ...formData, metodo: e.target.value as MetodoPago })}
                        options={Object.values(MetodoPago).map((m) => ({ value: m, label: m }))}
                    />
                </div>

                <div className={dv.grid2}>
                    <Input
                        label="Fecha"
                        type="date"
                        value={formData.fecha || ''}
                        onChange={(e) => setFormData({ ...formData, fecha: e.target.value })}
                    />
                    <Input
                        label="Observaciones"
                        value={formData.observaciones || ''}
                        onChange={(e) => setFormData({ ...formData, observaciones: e.target.value })}
                    />
                </div>

                <label className={dv.checkRow} htmlFor="afectarCaja">
                    <input
                        type="checkbox"
                        id="afectarCaja"
                        checked={afectarCaja}
                        onChange={(e) => setAfectarCaja(e.target.checked)}
                    />
                    <span>Afectar Caja (Crear como Gasto)</span>
                </label>

                {afectarCaja && (
                    <div className={`${dv.banner} ${dv.bannerWarning}`}>
                        El importe impactará en la Caja de manera automática como un Gasto.
                    </div>
                )}

                <div className={dv.formFooter}>
                    <Button variant="secondary" onClick={onClose}>Cancelar</Button>
                    <Button onClick={handleSave}>Registrar Pago</Button>
                </div>
            </div>
        </Modal>
    );
};
