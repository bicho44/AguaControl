import React, { useMemo, useState, useRef } from 'react';
import {
    ArrowLeft,
    FileText,
    AlertCircle,
    UploadCloud,
    ChevronDown,
    ChevronUp,
    Receipt,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useDataStore } from '../../hooks/useDataStore';
import { getPluginConfig } from '../../src/core/plugins/config';
import { Button, Card, Input, Select } from '../../src/shared/ui';
import { formatCurrency } from '../../src/shared/utils/format';
import { Proveedor, FacturaProveedor, PagoProveedor, EstadoFacturaProveedor } from '../../types';
import Modal from '../../components/Modal';
import { extractFacturaData } from './ocrService';
import { OcrConfig } from './ocrConfig';
import { collection, addDoc } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { useNotification } from '../../context/NotificationContext';
import { PagoProveedorModal } from './PagoProveedorModal';
import { FacturaPreviewModal } from './FacturaPreviewModal';
import { formatFacturaNumber } from './FacturasList';
import { getLocalDateString } from '../../utils/dateUtils';
import dv from '../../src/shared/ui/DataView.module.css';
import styles from './Proveedores.module.css';

export const ProveedorCuentaCorriente: React.FC<{
    proveedor: Proveedor;
    onBack: () => void;
}> = ({ proveedor, onBack }) => {
    const { facturasProveedor, pagosProveedor, empresaSettings } = useDataStore();
    const { showNotification } = useNotification();

    const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
    const [isPagoModalOpen, setIsPagoModalOpen] = useState(false);
    const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
    const [selectedFacturaForPago, setSelectedFacturaForPago] = useState<FacturaProveedor | null>(null);
    const [selectedFacturaForPreview, setSelectedFacturaForPreview] = useState<FacturaProveedor | null>(null);
    const [isExtracting, setIsExtracting] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [formData, setFormData] = useState<Partial<FacturaProveedor>>({
        proveedorId: proveedor.id,
        puntoVenta: 0,
        numeroComprobante: 0,
        tipoComprobante: 'A',
        fechaEmision: getLocalDateString(),
        fechaVencimiento: getLocalDateString(),
        subtotalNeto: 0,
        importeIva: 0,
        alicuotaIva: 21,
        percepciones: 0,
        total: 0,
        estado: EstadoFacturaProveedor.PENDIENTE,
    });

    const facturas = useMemo(
        () => facturasProveedor.filter((f) => f.proveedorId === proveedor.id),
        [facturasProveedor, proveedor.id]
    );
    const pagos = useMemo(
        () => pagosProveedor.filter((p) => p.proveedorId === proveedor.id),
        [pagosProveedor, proveedor.id]
    );

    const saldoTotal = facturas
        .filter((f) => f.estado !== EstadoFacturaProveedor.PAGADO)
        .reduce((acc, f) => acc + (f.saldoPagar || 0), 0);

    const movimientos = useMemo(() => {
        type Movimiento = {
            id: string;
            fecha: string;
            tipo: 'FACTURA' | 'PAGO';
            descripcion: string;
            debe: number;
            haber: number;
            estado?: string;
            data: any;
            pagosAsociados: PagoProveedor[];
        };

        const movs: Movimiento[] = [];
        const facturasMap = new Map<string, Movimiento>();

        facturas.forEach((f) => {
            const mov: Movimiento = {
                id: f.id,
                fecha: f.fechaEmision,
                tipo: 'FACTURA',
                descripcion: `Factura ${f.tipoComprobante || ''} ${formatFacturaNumber(f)}`,
                debe: f.total,
                haber: 0,
                estado: f.estado,
                data: f,
                pagosAsociados: [],
            };
            facturasMap.set(f.id, mov);
            movs.push(mov);
        });

        pagos.forEach((p) => {
            if (p.facturaProveedorId && facturasMap.has(p.facturaProveedorId)) {
                const movFac = facturasMap.get(p.facturaProveedorId)!;
                movFac.pagosAsociados.push(p);
                movFac.haber += p.monto;
            } else {
                movs.push({
                    id: p.id,
                    fecha: p.fecha,
                    tipo: 'PAGO',
                    descripcion: `Pago Adelanto (${p.metodo || ''})`,
                    debe: 0,
                    haber: p.monto,
                    data: p,
                    pagosAsociados: [],
                });
            }
        });

        return movs.sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());
    }, [facturas, pagos]);

    let saldoAcumulado = 0;
    const movimientosConSaldo = movimientos.map((m) => {
        saldoAcumulado += m.debe - m.haber;
        return { ...m, saldo: saldoAcumulado };
    });

    const [expandedMovIds, setExpandedMovIds] = useState<Set<string>>(new Set());

    const toggleExpand = (id: string) => {
        const next = new Set(expandedMovIds);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setExpandedMovIds(next);
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsExtracting(true);
        showNotification('Procesando factura con IA...', 'success');

        try {
            const reader = new FileReader();
            reader.onload = async (event) => {
                try {
                    const base64String = (event.target?.result as string).split(',')[1];
                    const { ocr } = getPluginConfig<{ ocr?: OcrConfig }>(empresaSettings, 'proveedores');
                    const extractedData = await extractFacturaData(base64String, file.type, ocr);

                    setFormData({
                        ...formData,
                        puntoVenta: extractedData.puntoVenta || 0,
                        numeroComprobante: extractedData.numeroComprobante || 0,
                        tipoComprobante: extractedData.tipoComprobante || 'A',
                        fechaEmision:
                            extractedData.fechaEmision || getLocalDateString(),
                        fechaVencimiento:
                            extractedData.fechaVencimiento || getLocalDateString(),
                        subtotalNeto: extractedData.subtotalNeto || 0,
                        importeIva: extractedData.importeIva || 0,
                        alicuotaIva: extractedData.alicuotaIva || 21,
                        percepciones: extractedData.percepciones || 0,
                        total: extractedData.total || 0,
                    });

                    showNotification('Datos extraídos correctamente', 'success');
                } catch (error: any) {
                    console.error(error);
                    showNotification('Error extrayendo datos: ' + error.message, 'error');
                } finally {
                    setIsExtracting(false);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                }
            };
            reader.readAsDataURL(file);
        } catch (error) {
            console.error(error);
            setIsExtracting(false);
            showNotification('Error al leer el archivo', 'error');
        }
    };

    const handleSaveInvoice = async () => {
        if (
            formData.puntoVenta === undefined ||
            formData.numeroComprobante === undefined ||
            !formData.total
        ) {
            showNotification('Completar número y total de factura', 'error');
            return;
        }

        try {
            const dataToSave = {
                ...formData,
                saldoPagar: formData.total,
                estado: EstadoFacturaProveedor.PENDIENTE,
            };

            await addDoc(collection(db, 'facturas_proveedor'), dataToSave);
            showNotification('Factura registrada con éxito', 'success');
            setIsUploadModalOpen(false);
            setFormData({
                proveedorId: proveedor.id,
                puntoVenta: 0,
                numeroComprobante: 0,
                tipoComprobante: 'A',
                fechaEmision: getLocalDateString(),
                fechaVencimiento: getLocalDateString(),
                subtotalNeto: 0,
                importeIva: 0,
                alicuotaIva: 21,
                percepciones: 0,
                total: 0,
                estado: EstadoFacturaProveedor.PENDIENTE,
            });
        } catch (e) {
            console.error(e);
            showNotification('Error al guardar la factura', 'error');
        }
    };

    return (
        <div className={dv.container}>
            <div className={dv.toolbarGroup}>
                <Button variant="secondary" onClick={onBack} size="sm">
                    <ArrowLeft size={14} /> Volver
                </Button>
                <div>
                    <h2 className={dv.title}>Cuenta Corriente</h2>
                    <p className={dv.subtitle}>
                        {proveedor.nombre} {proveedor.cuit && `(CUIT: ${proveedor.cuit})`}
                    </p>
                </div>
            </div>

            <div className={dv.grid3}>
                <div className={dv.kpiCard}>
                    <div className={dv.toolbarGroup} style={{ marginBottom: 'var(--space-1)' }}>
                        <AlertCircle size={15} style={{ color: 'var(--color-danger)' }} />
                        <span className={dv.kpiLabel} style={{ margin: 0 }}>Saldo Pendiente</span>
                    </div>
                    <p className={`${dv.kpiValue} ${saldoTotal > 0 ? dv.numDanger : dv.numSuccess}`}>
                        {formatCurrency(saldoTotal)}
                    </p>
                </div>

                <Card compact>
                    <button
                        type="button"
                        className={styles.actionCard}
                        onClick={() => setIsUploadModalOpen(true)}
                    >
                        <UploadCloud size={22} />
                        <span>Ingresar Factura</span>
                    </button>
                </Card>
            </div>

            <div className={dv.container} style={{ gap: 'var(--space-2)' }}>
                {movimientosConSaldo.map((m, idx) => {
                    const isExpanded = expandedMovIds.has(m.id);
                    const hasPagos = m.pagosAsociados.length > 0;

                    return (
                        <div key={`${m.tipo}-${m.id}-${idx}`} className={styles.movCard}>
                            <div
                                className={styles.movHead}
                                onClick={() => hasPagos && toggleExpand(m.id)}
                            >
                                <div className={styles.brandRow}>
                                    <div
                                        className={styles.ojoIcon}
                                        style={
                                            m.tipo === 'FACTURA'
                                                ? {
                                                      backgroundColor: 'rgba(220, 38, 38, 0.1)',
                                                      color: 'var(--color-danger)',
                                                  }
                                                : {
                                                      backgroundColor: 'var(--color-success-bg)',
                                                      color: 'var(--color-success)',
                                                  }
                                        }
                                    >
                                        {m.tipo === 'FACTURA' ? (
                                            <FileText size={16} />
                                        ) : (
                                            <Receipt size={16} />
                                        )}
                                    </div>
                                    <div>
                                        <div className={dv.toolbarGroup}>
                                            <span className={dv.primaryCell}>{m.descripcion}</span>
                                            {m.tipo === 'FACTURA' && (
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setSelectedFacturaForPreview(m.data);
                                                        setIsPreviewModalOpen(true);
                                                    }}
                                                >
                                                    Ver detalle
                                                </Button>
                                            )}
                                        </div>
                                        <p className={dv.subtitle}>
                                            {new Date(m.fecha + 'T00:00:00').toLocaleDateString()}
                                        </p>
                                    </div>
                                </div>

                                <div className={dv.toolbarGroup} style={{ gap: 'var(--space-4)' }}>
                                    <div className={dv.right}>
                                        <p className={dv.kpiLabel}>Movimiento</p>
                                        {m.debe > 0 && (
                                            <span className={`${dv.num} ${dv.numDanger}`}>
                                                -{formatCurrency(m.debe)}
                                            </span>
                                        )}
                                        {m.haber > 0 && (
                                            <span className={`${dv.num} ${dv.numSuccess}`}>
                                                +{formatCurrency(m.haber)}
                                            </span>
                                        )}
                                    </div>

                                    <div className={dv.right}>
                                        <p className={dv.kpiLabel}>Saldo</p>
                                        <span className={dv.num}>{formatCurrency(m.saldo)}</span>
                                    </div>

                                    <div>
                                        {m.tipo === 'FACTURA' &&
                                            m.estado === EstadoFacturaProveedor.PENDIENTE && (
                                                <Button
                                                    variant="danger"
                                                    size="sm"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setSelectedFacturaForPago(m.data);
                                                        setIsPagoModalOpen(true);
                                                    }}
                                                >
                                                    Pagar
                                                </Button>
                                            )}
                                        {m.tipo === 'FACTURA' &&
                                            m.estado === EstadoFacturaProveedor.PAGADO_PARCIAL && (
                                                <Button
                                                    variant="secondary"
                                                    size="sm"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setSelectedFacturaForPago(m.data);
                                                        setIsPagoModalOpen(true);
                                                    }}
                                                >
                                                    Parcial
                                                </Button>
                                            )}
                                        {m.tipo === 'FACTURA' &&
                                            m.estado === EstadoFacturaProveedor.PAGADO && (
                                                <span className={`${dv.badge} ${dv.badgeSuccess}`}>
                                                    Pagado
                                                </span>
                                            )}
                                        {m.tipo === 'PAGO' && (
                                            <span className={`${dv.badge} ${dv.badgeInfo}`}>
                                                Anticipo
                                            </span>
                                        )}
                                    </div>

                                    {hasPagos && (
                                        <span className={dv.mutedCell}>
                                            {isExpanded ? (
                                                <ChevronUp size={16} />
                                            ) : (
                                                <ChevronDown size={16} />
                                            )}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <AnimatePresence>
                                {isExpanded && hasPagos && (
                                    <motion.div
                                        initial={{ height: 0, opacity: 0 }}
                                        animate={{ height: 'auto', opacity: 1 }}
                                        exit={{ height: 0, opacity: 0 }}
                                        className={styles.movBody}
                                    >
                                        <p className={dv.kpiLabel}>Pagos imputados a esta factura</p>
                                        {m.pagosAsociados.map((p, pIdx) => (
                                            <div key={pIdx} className={styles.detailRow}>
                                                <div>
                                                    <span className={dv.primaryCell}>
                                                        Pago {p.metodo}
                                                    </span>{' '}
                                                    <span className={dv.mutedCell}>
                                                        ({new Date(p.fecha + 'T00:00:00').toLocaleDateString()})
                                                    </span>
                                                </div>
                                                <span className={`${dv.num} ${dv.numSuccess}`}>
                                                    +{formatCurrency(p.monto)}
                                                </span>
                                            </div>
                                        ))}
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    );
                })}

                {movimientosConSaldo.length === 0 && (
                    <Card className={dv.empty}>
                        No se encontraron movimientos financieros para este proveedor.
                    </Card>
                )}
            </div>

            <FacturaPreviewModal
                isOpen={isPreviewModalOpen}
                onClose={() => {
                    setIsPreviewModalOpen(false);
                    setSelectedFacturaForPreview(null);
                }}
                factura={selectedFacturaForPreview}
                proveedor={proveedor}
            />

            <PagoProveedorModal
                isOpen={isPagoModalOpen}
                onClose={() => {
                    setIsPagoModalOpen(false);
                    setSelectedFacturaForPago(null);
                }}
                initialFacturaId={selectedFacturaForPago?.id}
                initialProveedorId={proveedor.id}
            />

            <Modal
                isOpen={isUploadModalOpen}
                onClose={() => setIsUploadModalOpen(false)}
                title="Cargar Factura de Proveedor"
                className={styles.wideModal}
            >
                <div className={dv.form}>
                    <div className={`${dv.banner} ${dv.bannerInfo}`} style={{ flexDirection: 'column' }}>
                        <strong style={{ fontSize: 'var(--text-sm)' }}>
                            1. Extraer datos con IA (Opcional)
                        </strong>
                        <input
                            type="file"
                            accept="image/*,.pdf"
                            onChange={handleFileUpload}
                            ref={fileInputRef}
                            disabled={isExtracting}
                        />
                        {isExtracting && (
                            <span className={dv.mutedCell}>
                                Analizando documento, por favor espere...
                            </span>
                        )}
                    </div>

                    <div className={dv.grid3}>
                        <Select
                            label="Tipo *"
                            value={formData.tipoComprobante || ''}
                            onChange={(e) =>
                                setFormData({ ...formData, tipoComprobante: e.target.value as any })
                            }
                            options={[
                                { value: 'A', label: 'Factura A' },
                                { value: 'B', label: 'Factura B' },
                                { value: 'C', label: 'Factura C' },
                                { value: 'M', label: 'Factura M' },
                                { value: 'Ticket', label: 'Ticket' },
                            ]}
                        />
                        <Input
                            type="number"
                            label="Pto. Venta *"
                            value={formData.puntoVenta || ''}
                            onChange={(e) =>
                                setFormData({
                                    ...formData,
                                    puntoVenta: parseInt(e.target.value, 10) || 0,
                                })
                            }
                        />
                        <Input
                            type="number"
                            label="Nro. Comprobante *"
                            value={formData.numeroComprobante || ''}
                            onChange={(e) =>
                                setFormData({
                                    ...formData,
                                    numeroComprobante: parseInt(e.target.value, 10) || 0,
                                })
                            }
                        />
                    </div>
                    <div className={dv.grid4}>
                        <Input
                            label="Fecha Emisión"
                            type="date"
                            value={formData.fechaEmision || ''}
                            onChange={(e) => setFormData({ ...formData, fechaEmision: e.target.value })}
                        />
                        <Input
                            label="Neto"
                            type="number"
                            step="0.01"
                            value={formData.subtotalNeto || ''}
                            onChange={(e) =>
                                setFormData({ ...formData, subtotalNeto: parseFloat(e.target.value) })
                            }
                        />
                        <Input
                            label="IVA"
                            type="number"
                            step="0.01"
                            value={formData.importeIva || ''}
                            onChange={(e) =>
                                setFormData({ ...formData, importeIva: parseFloat(e.target.value) })
                            }
                        />
                        <Input
                            label="Total *"
                            type="number"
                            step="0.01"
                            value={formData.total || ''}
                            onChange={(e) =>
                                setFormData({ ...formData, total: parseFloat(e.target.value) })
                            }
                        />
                    </div>

                    <div className={dv.formFooter}>
                        <Button variant="secondary" onClick={() => setIsUploadModalOpen(false)}>
                            Cancelar
                        </Button>
                        <Button disabled={isExtracting} onClick={handleSaveInvoice}>
                            Guardar Factura
                        </Button>
                    </div>
                </div>
            </Modal>
        </div>
    );
};
