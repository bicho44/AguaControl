import React from 'react';
import Modal from '../../components/Modal';
import { Button } from '../../src/shared/ui';
import { formatCurrency } from '../../src/shared/utils/format';
import { FacturaProveedor, Proveedor, EstadoFacturaProveedor } from '../../types';
import { formatFacturaNumber } from './FacturasList';
import dv from '../../src/shared/ui/DataView.module.css';
import styles from './Proveedores.module.css';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    factura: FacturaProveedor | null;
    proveedor: Proveedor | null | undefined;
}

const estadoBadgeClass = (estado?: EstadoFacturaProveedor) => {
    if (estado === EstadoFacturaProveedor.PAGADO) return `${dv.badge} ${dv.badgeSuccess}`;
    if (estado === EstadoFacturaProveedor.PAGADO_PARCIAL) return `${dv.badge} ${dv.badgeWarning}`;
    return `${dv.badge} ${dv.badgeDanger}`;
};

export const FacturaPreviewModal: React.FC<Props> = ({ isOpen, onClose, factura, proveedor }) => {
    if (!factura) return null;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Detalle de Factura" className={styles.wideModal}>
            <div className={dv.form}>
                <div className={dv.headerRow} style={{ borderBottom: '1px solid var(--color-border)', paddingBottom: 'var(--space-3)' }}>
                    <div>
                        <h2 className={dv.title}>{proveedor?.nombre || 'Proveedor Desconocido'}</h2>
                        <p className={dv.subtitle}>CUIT: {proveedor?.cuit || 'N/A'}</p>
                    </div>
                    <div className={dv.right}>
                        <p className={dv.kpiLabel}>Comprobante</p>
                        <p className={dv.primaryCell} style={{ fontSize: 'var(--text-lg)' }}>
                            [{factura.tipoComprobante || 'A'}] {formatFacturaNumber(factura)}
                        </p>
                    </div>
                </div>

                <div className={`${dv.grid3} ${styles.detailBox}`}>
                    <div>
                        <p className={dv.kpiLabel}>F. Emisión</p>
                        <p className={dv.primaryCell}>{factura.fechaEmision}</p>
                    </div>
                    <div>
                        <p className={dv.kpiLabel}>F. Vencimiento</p>
                        <p className={dv.primaryCell}>{factura.fechaVencimiento || '-'}</p>
                    </div>
                    <div>
                        <p className={dv.kpiLabel}>Estado</p>
                        <span className={estadoBadgeClass(factura.estado)}>{factura.estado}</span>
                    </div>
                </div>

                {(factura.observacionesMarkdown || factura.observaciones) && (
                    <div>
                        <p className={dv.kpiLabel}>Detalle / Conceptos</p>
                        <div className={styles.detailBox} style={{ whiteSpace: 'pre-wrap', fontSize: 'var(--text-sm)' }}>
                            {factura.observacionesMarkdown || factura.observaciones}
                        </div>
                    </div>
                )}

                <div>
                    <p className={dv.kpiLabel}>Desglose de Totales</p>
                    <div className={styles.detailBox}>
                        <div className={styles.detailRow}>
                            <span className={dv.mutedCell}>Subtotal Neto</span>
                            <span className={dv.primaryCell}>{formatCurrency(factura.subtotalNeto || 0)}</span>
                        </div>

                        {factura.alicuotasIva && factura.alicuotasIva.length > 0 ? (
                            factura.alicuotasIva.map((iva, idx) => (
                                <div key={idx} className={styles.detailRow} style={{ paddingLeft: 'var(--space-3)', borderLeft: '2px solid var(--color-border-strong)' }}>
                                    <span className={dv.mutedCell}>IVA ({iva.alicuota}%)</span>
                                    <span className={dv.primaryCell}>{formatCurrency(iva.importe || 0)}</span>
                                </div>
                            ))
                        ) : (
                            <div className={styles.detailRow}>
                                <span className={dv.mutedCell}>IVA ({factura.alicuotaIva || 21}%)</span>
                                <span className={dv.primaryCell}>{formatCurrency(factura.importeIva || 0)}</span>
                            </div>
                        )}

                        {factura.otrosImpuestos && factura.otrosImpuestos.map((imp, idx) => (
                            <div key={idx} className={styles.detailRow}>
                                <span className={dv.mutedCell}>{imp.nombre}</span>
                                <span className={dv.primaryCell}>{formatCurrency(imp.monto || 0)}</span>
                            </div>
                        ))}

                        {(!factura.otrosImpuestos || factura.otrosImpuestos.length === 0) && factura.percepciones ? (
                            <div className={styles.detailRow}>
                                <span className={dv.mutedCell}>Otras Percepciones</span>
                                <span className={dv.primaryCell}>{formatCurrency(factura.percepciones || 0)}</span>
                            </div>
                        ) : null}

                        <div className={styles.detailRow} style={{ borderTop: '1px solid var(--color-border)', paddingTop: 'var(--space-2)' }}>
                            <span className={dv.primaryCell}>TOTAL</span>
                            <span className={dv.kpiValue} style={{ color: 'var(--color-brand-600)' }}>
                                {formatCurrency(factura.total || 0)}
                            </span>
                        </div>

                        <div className={styles.detailRow}>
                            <span className={dv.primaryCell}>SALDO A PAGAR</span>
                            <span className={`${dv.kpiValue} ${dv.numDanger}`}>
                                {formatCurrency(factura.saldoPagar || 0)}
                            </span>
                        </div>
                    </div>
                </div>

                <div className={dv.formFooter}>
                    <Button onClick={onClose} variant="secondary">Cerrar</Button>
                </div>
            </div>
        </Modal>
    );
};
