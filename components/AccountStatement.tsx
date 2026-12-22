import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, ChevronUp, FileText, Receipt, AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import { EstadoFactura, Factura, Remito, RegistroPago, Producto, Cliente } from '../types';
import { formatCurrency } from '../src/shared/utils';
import dv from '../src/shared/ui/DataView.module.css';
import styles from './AccountStatement.module.css';

interface TransactionRowProps {
  item: any;
  type: 'factura' | 'remito';
  payments: RegistroPago[];
  total: number;
}

const TransactionRow: React.FC<TransactionRowProps> = ({ item, type, payments, total }) => {
  const [isOpen, setIsOpen] = useState(false);
  const pagado = payments.reduce((sum, p) => sum + (p.monto || 0), 0);
  const saldo = total - pagado;
  const isPaid = type === 'factura' ? item.estado === EstadoFactura.PAGADO : saldo <= 0 && total > 0;
  const isPartial = pagado > 0 && saldo > 0;

  return (
    <div className={styles.rowCard}>
      <div className={styles.rowHead} onClick={() => setIsOpen(!isOpen)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <span className={`${styles.iconBox} ${type === 'factura' ? styles.iconFactura : styles.iconRemito}`}>
            {type === 'factura' ? <FileText size={16} /> : <Receipt size={16} />}
          </span>
          <div style={{ minWidth: 0 }}>
            <div className={dv.primaryCell}>
              {type === 'factura'
                ? `Factura ${item.puntoVenta !== undefined && item.numeroComprobante !== undefined ? `${item.puntoVenta.toString().padStart(4, '0')}-${item.numeroComprobante.toString().padStart(8, '0')}` : (item.numero || 'S/N')}`
                : `Remito ${item.puntoVenta}-${item.numero}`}
            </div>
            <div className={dv.mutedCell}>{new Date(item.fecha + 'T00:00:00').toLocaleDateString()}</div>
          </div>
        </div>

        <div className={dv.actionGroup}>
          <div className={dv.right}>
            <div className={dv.num}>{formatCurrency(total)}</div>
            <div style={{ marginTop: 2 }}>
              {isPaid ? (
                <span className={`${dv.badge} ${dv.badgeSuccess}`}><CheckCircle2 size={11} style={{ marginRight: 3 }} /> Pagado</span>
              ) : isPartial ? (
                <span className={`${dv.badge} ${dv.badgeWarning}`}><Clock size={11} style={{ marginRight: 3 }} /> Parcial (-{formatCurrency(saldo)})</span>
              ) : (
                <span className={`${dv.badge} ${dv.badgeDanger}`}><AlertCircle size={11} style={{ marginRight: 3 }} /> Pendiente</span>
              )}
            </div>
          </div>
          {payments.length > 0 && (isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />)}
        </div>
      </div>

      <AnimatePresence>
        {isOpen && payments.length > 0 && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
          >
            <div className={styles.details}>
              <p className={dv.kpiLabel} style={{ margin: 0 }}>Pagos imputados</p>
              {payments.map((p, idx) => (
                <div key={idx} className={styles.payRow}>
                  <span>
                    <span className={styles.dot} />
                    {new Date(p.fecha + 'T00:00:00').toLocaleDateString()} — {p.metodo}
                  </span>
                  <strong>+{formatCurrency(p.monto)}</strong>
                </div>
              ))}
              <div className={styles.totalRow}>
                <span>TOTAL PAGADO</span>
                <span style={{ color: 'var(--color-success)' }}>{formatCurrency(pagado)}</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

interface AccountStatementProps {
  cliente: Cliente;
  facturas: Factura[];
  remitos: Remito[];
  productos: Producto[];
  registrosPago: RegistroPago[];
  showTitle?: boolean;
}

export const AccountStatement: React.FC<AccountStatementProps> = ({
  cliente,
  facturas,
  remitos,
  productos,
  registrosPago,
  showTitle = true,
}) => {
  const productosMap = new Map(productos.map(p => [p.id, p]));
  const preciosEspecialesMap = new Map(cliente.preciosEspeciales?.map(p => [p.productoId, p.precio]));

  const getRemitoTotal = (r: Remito) => r.movimientos.reduce((sum: number, mov: any) => {
    const prod = productosMap.get(mov.productoId);
    if (!prod) return sum;
    const precio = mov.precioUnitario ?? preciosEspecialesMap.get(mov.productoId) ?? prod.precio;
    return sum + mov.entregados * precio;
  }, 0);

  const timelineItems = [
    ...facturas.filter(f => f.clienteId === cliente.id).map(f => ({ ...f, _type: 'factura' as const, _total: f.monto })),
    ...remitos.filter(r => r.clienteId === cliente.id && !r.facturaId && !r.esAjuste).map(r => ({ ...r, _type: 'remito' as const, _total: getRemitoTotal(r) })),
  ].sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

  const deudaTotal = timelineItems.reduce((sum, item) => {
    if (item._type === 'factura' && item.estado === EstadoFactura.ANULADO) return sum;
    const subPagado = (item.pagoIds || []).reduce((ps: number, id: string) => {
      const pago = registrosPago.find(p => p.id === id);
      return ps + (pago?.monto || 0);
    }, 0);
    return sum + (item._total - subPagado);
  }, 0);

  return (
    <div className={dv.container}>
      {showTitle && (
        <header className={styles.header}>
          <div>
            <h1 className={dv.title}>Cuenta Corriente</h1>
            <p className={dv.subtitle}>{cliente.nombre}</p>
          </div>
          <div className={styles.balanceCard}>
            <p className={styles.balanceLabel}>Saldo deuda</p>
            <p className={styles.balanceValue}>{formatCurrency(deudaTotal)}</p>
          </div>
        </header>
      )}

      <div>
        <h3 className={dv.kpiLabel}>Timeline de transacciones</h3>
        {timelineItems.length > 0 ? (
          timelineItems.map(item => (
            <TransactionRow
              key={item.id}
              item={item}
              type={item._type}
              total={item._total}
              payments={(item.pagoIds || []).map((id: string) => registrosPago.find(p => p.id === id)).filter(Boolean) as RegistroPago[]}
            />
          ))
        ) : (
          <div className={dv.empty}>Sin movimientos registrados</div>
        )}
      </div>
    </div>
  );
};
