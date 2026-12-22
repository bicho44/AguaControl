import React, { useMemo, useState, useEffect, useCallback } from 'react';
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
} from 'recharts';
import {
  Calendar,
  AlertTriangle,
  Settings2,
  X,
  Plus,
  ChevronDown,
  ChevronUp,
  Receipt,
  FileText,
  CheckCircle2,
  Clock,
  AlertCircle,
  Check,
  Inbox,
} from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { AnimatePresence, motion } from 'motion/react';
import { ReactSortable } from 'react-sortablejs';
import Modal from '../components/Modal';
import { Button, Card } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';
import styles from './DashboardView.module.css';
import { formatCurrency } from '../src/shared/utils';
import {
  Remito,
  Producto,
  TipoProducto,
  RegistroPago,
  Gasto,
  MetodoPago,
  Usuario,
  Cliente,
  VentaVendedor,
  DiaSemana,
  EmpresaSettings,
  TipoVendedor,
  Rol,
  PagoDetalle,
  CausaRecambio,
  PlanillaDiaria,
  MovimientoStockPlanta,
  LogLevel,
} from '../types';
import LeafletMap from '../components/LeafletMap';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { getLocalDateString } from '../utils/dateUtils';
import RemitoForm from '../components/RemitoForm';
import CajaUnifiedForm from '../components/CajaUnifiedForm';
import plugins, { getPluginDashboardWidget, hasPluginDashboardWidget, isPluginEnabled } from '../plugins';
import PluginErrorBoundary from '../components/PluginErrorBoundary';
import { useDataStore } from '../hooks/useDataStore';

interface DashboardViewProps {
  remitos: Remito[];
  productos: Producto[];
  registrosPago: RegistroPago[];
  gastos: Gasto[];
  usuarios: Usuario[];
  clientes: Cliente[];
  ventasVendedor: VentaVendedor[];
  empresaSettings?: EmpresaSettings;
  causasRecambio: CausaRecambio[];
  planillas: PlanillaDiaria[];
  movimientosPlanta: MovimientoStockPlanta[];
  facturas?: any[];
  addRemito?: (remito: any) => Promise<void>;
  addPagoManual?: (pago: any) => Promise<void>;
  addGasto?: (gasto: any) => Promise<void>;
  addVentaVendedor?: (venta: any) => Promise<void>;
  addCliente?: (cliente: any) => Promise<string>;
  addPagoToFactura?: (facturaId: string, fecha: string, pagos: PagoDetalle[]) => Promise<void>;
  setCurrentView?: (view: any) => void;
}

const StatsCard: React.FC<{
  title: string;
  stats: { byProduct: { [key: string]: number } };
  productos: Producto[];
}> = ({ title, stats, productos }) => {
  const shortName = (name: string) => {
    const prod = productos.find(p => p.nombre === name);
    if (prod?.abreviatura) return prod.abreviatura;
    return name.replace('Bidón ', '').replace(' Retornable', '').replace(' Descartable', '');
  };

  return (
    <Card title={title} compact>
      <div className={styles.statsBody}>
        {Object.keys(stats.byProduct).length > 0 ? (
          Object.entries(stats.byProduct)
            .sort(([, valueA], [, valueB]) => (valueB as number) - (valueA as number))
            .map(([name, value]) => (
              <div key={name} className={styles.statsRow}>
                <span className={styles.statsName}>{shortName(name)}</span>
                <span className={styles.statsValue}>{value}</span>
              </div>
            ))
        ) : (
          <div className={styles.statsEmpty}>
            <Inbox size={24} />
            <span>Sin movimientos</span>
          </div>
        )}
      </div>
    </Card>
  );
};

const tooltipStyle = {
  backgroundColor: '#ffffff',
  border: '1px solid #cfe3ec',
  borderRadius: '8px',
  color: '#082f49',
  fontSize: '12px',
  fontWeight: 600,
  zIndex: 100,
};

const InternalVendorDashboard: React.FC<{
  user: Usuario;
  remitos: Remito[];
  productosMap: Map<string, Producto>;
  planillas: PlanillaDiaria[];
  clientes: Cliente[];
  onOpenRemito: (clienteId?: string) => void;
}> = ({ user, remitos, productosMap, planillas, clientes, onOpenRemito }) => {
  const misRemitos = useMemo(() => remitos.filter(r => r.vendedorId === user.id && !r.esAjuste), [remitos, user.id]);

  const todayStr = useMemo(() => getLocalDateString(), []);
  const currentDay = useMemo(() => {
    const days = [DiaSemana.DOMINGO, DiaSemana.LUNES, DiaSemana.MARTES, DiaSemana.MIERCOLES, DiaSemana.JUEVES, DiaSemana.VIERNES, DiaSemana.SABADO];
    return days[new Date().getDay()];
  }, []);

  const { entregasTotal, chartData, entregasHoy, entregasAyer } = useMemo(() => {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const yesterdayStr = getLocalDateString(yesterday);

    const remitosMes = misRemitos.filter(r => new Date(r.fecha).getTime() >= startOfMonth.getTime());
    const totalEntregado: Record<string, number> = {};
    const cantHoy: Record<string, number> = {};
    const cantAyer: Record<string, number> = {};
    const dataPorDia: Record<string, Record<string, number>> = {};

    remitosMes.forEach(r => {
      const day = new Date(r.fecha + 'T00:00:00').getDate();
      if (!dataPorDia[day]) dataPorDia[day] = {};
      r.movimientos.forEach(m => {
        const prod = productosMap.get(m.productoId);
        if (prod && prod.tipo === TipoProducto.RETORNABLE) {
          totalEntregado[prod.nombre] = (totalEntregado[prod.nombre] || 0) + m.entregados;
          dataPorDia[day][prod.nombre] = (dataPorDia[day][prod.nombre] || 0) + m.entregados;
        }
      });
    });

    misRemitos.forEach(r => {
      const rDate = r.fecha.split('T')[0];
      if (rDate === todayStr || rDate === yesterdayStr) {
        r.movimientos.forEach(m => {
          const p = productosMap.get(m.productoId);
          if (p && p.tipo === TipoProducto.RETORNABLE) {
            if (rDate === todayStr) cantHoy[p.nombre] = (cantHoy[p.nombre] || 0) + m.entregados;
            else cantAyer[p.nombre] = (cantAyer[p.nombre] || 0) + m.entregados;
          }
        });
      }
    });

    const chart = Object.keys(dataPorDia).map(day => ({ name: `Día ${day}`, ...dataPorDia[day] }));
    return { entregasTotal: totalEntregado, chartData: chart, entregasHoy: cantHoy, entregasAyer: cantAyer };
  }, [misRemitos, productosMap, todayStr]);

  const cargaStatus = useMemo(() => {
    const planillaHoy = planillas.find(p => p.repartidorId === user.id && p.fecha === todayStr);
    if (!planillaHoy) return null;

    const cargaTotal: Record<string, number> = {};
    planillaHoy.cargaInicial.forEach(item => {
      cargaTotal[item.productoId] = (cargaTotal[item.productoId] || 0) + item.cantidad;
    });
    planillaHoy.recargas?.forEach(rec => {
      rec.items.forEach(item => {
        cargaTotal[item.productoId] = (cargaTotal[item.productoId] || 0) + item.cantidad;
      });
    });

    const entregadoHoy: Record<string, number> = {};
    misRemitos.filter(r => r.fecha === todayStr).forEach(r => {
      r.movimientos.forEach(m => {
        entregadoHoy[m.productoId] = (entregadoHoy[m.productoId] || 0) + m.entregados;
      });
    });

    return { cargaTotal, entregadoHoy };
  }, [user.id, planillas, todayStr, misRemitos]);

  const visitasDelDia = useMemo(() => clientes.filter(c => c.sucursales.some(s => {
    const assignedDriver = s.repartidoresPorDia?.[currentDay];
    if (assignedDriver) return assignedDriver === user.id;
    return s.diasReparto?.includes(currentDay as DiaSemana);
  })).map(c => ({
    ...c,
    visitado: misRemitos.some(r => r.clienteId === c.id && r.fecha === todayStr),
  })), [user.id, clientes, currentDay, misRemitos, todayStr]);

  return (
    <div className={styles.page}>
      <div className={styles.headerRow}>
        <h2 className={styles.title}>
          Rendimiento: <span className={styles.titleAccent}>{user.nombre}</span>
        </h2>
        <Button onClick={() => onOpenRemito()}>
          <Plus size={16} /> Nuevo remito rápido
        </Button>
      </div>

      {visitasDelDia.length > 0 && (
        <Card title={`Ruta del día (${currentDay})`} compact>
          <div className={styles.visitGrid}>
            {visitasDelDia.map(cliente => (
              <button
                key={cliente.id}
                type="button"
                onClick={() => !cliente.visitado && onOpenRemito(cliente.id)}
                className={`${styles.visitCard} ${cliente.visitado ? styles.visitDone : ''}`}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <p className={`${styles.visitName} ${cliente.visitado ? styles.visitNameDone : ''}`}>
                    {cliente.nombre}
                  </p>
                  <p className={styles.visitAddress}>{cliente.sucursales[0]?.direccion}</p>
                </div>
                {cliente.visitado ? (
                  <span className={styles.visitCheck}><Check size={12} /></span>
                ) : (
                  <span className={`${dv.badge} ${dv.badgeInfo}`}>Visitar</span>
                )}
              </button>
            ))}
          </div>
        </Card>
      )}

      {cargaStatus && (
        <Card title="Control de carga (hoy)" compact>
          <div className={styles.loadGrid}>
            {Object.entries(cargaStatus.cargaTotal).map(([prodId, cargaVal]) => {
              const prod = productosMap.get(prodId);
              const carga = cargaVal as number;
              const entregado = cargaStatus.entregadoHoy[prodId] || 0;
              const disponible = carga - entregado;
              return (
                <div key={prodId} className={styles.loadChip}>
                  <div style={{ minWidth: 0 }}>
                    <div className={dv.mutedCell}>{prod?.nombre}</div>
                    <div className={styles.loadQty}>{entregado} / {carga}</div>
                  </div>
                  <span className={`${dv.badge} ${disponible <= 5 ? dv.badgeDanger : dv.badgeInfo}`}>
                    Disp. {disponible}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <div className={dv.grid2}>
        <Card title="Ritmo de entrega (hoy vs ayer)" compact>
          {Object.keys(entregasHoy).length > 0 || Object.keys(entregasAyer).length > 0 ? (
            Array.from(new Set([...Object.keys(entregasHoy), ...Object.keys(entregasAyer)])).map(prodName => (
              <div key={prodName} className={styles.paceRow}>
                <span className={dv.primaryCell} style={{ fontSize: 'var(--text-xs)' }}>{prodName}</span>
                <div className={styles.paceCols}>
                  <div>
                    <div className={styles.statsValue}>{entregasHoy[prodName] || 0}</div>
                    <div className={dv.mutedCell}>Hoy</div>
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--color-text-muted)' }}>{entregasAyer[prodName] || 0}</div>
                    <div className={dv.mutedCell}>Ayer</div>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className={dv.empty}>Sin entregas</div>
          )}
        </Card>

        <Card title="Total mensual" compact>
          {Object.keys(entregasTotal).length > 0 ? (
            Object.entries(entregasTotal).map(([prodName, total]) => (
              <div key={prodName} className={styles.paceRow}>
                <span className={dv.primaryCell} style={{ fontSize: 'var(--text-xs)' }}>{prodName}</span>
                <span className={styles.statsValue} style={{ fontSize: '1.125rem' }}>{total}</span>
              </div>
            ))
          ) : (
            <div className={dv.empty}>Sin entregas este mes</div>
          )}
        </Card>
      </div>

      <Card title="Progreso diario de entregas">
        <div className={styles.chartBoxSm}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(128, 128, 128, 0.12)" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10 }} />
              <YAxis axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} />
              {Object.keys(entregasTotal).map((prodName, idx) => {
                const color = (Array.from(productosMap.values()) as any[]).find(p => p.nombre === prodName)?.color || ['#0284c7', '#10b981', '#f59e0b', '#ef4444'][idx % 4];
                return (
                  <Area key={prodName} type="monotone" dataKey={prodName} stroke={color} fillOpacity={0.12} fill={color} strokeWidth={2} name={prodName} />
                );
              })}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
};

const ExternalMovementRow: React.FC<{
  item: any;
  productosMap: Map<string, Producto>;
}> = ({ item, productosMap }) => {
  const [isOpen, setIsOpen] = useState(false);
  const isCompra = item.type === 'compra';
  const hasSubItems = item.subItems && item.subItems.length > 0;
  const totalPagado = (item.subItems || []).reduce((sum: number, sub: any) => sum + sub.monto, 0);
  const saldo = Math.abs(item.monto) - totalPagado;
  const isPaid = isCompra && saldo <= 0.01;
  const isPartial = isCompra && totalPagado > 0 && saldo > 0.01;

  return (
    <div className={styles.movementCard}>
      <div
        onClick={() => (hasSubItems || isCompra) && setIsOpen(!isOpen)}
        className={`${styles.movementRow} ${(hasSubItems || isCompra) ? styles.movementClickable : ''}`}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <span className={`${styles.movementIcon} ${item.type === 'compra' ? styles.movementIconCompra : item.type === 'pago' ? styles.movementIconPago : styles.movementIconGasto}`}>
            {item.type === 'compra' ? <FileText size={16} /> : item.type === 'pago' ? <Receipt size={16} /> : <AlertTriangle size={16} />}
          </span>
          <div style={{ minWidth: 0 }}>
            <div className={dv.primaryCell}>{item.concepto}</div>
            <div className={dv.mutedCell}>
              {new Date(item.fecha + 'T00:00:00').toLocaleDateString()} · {item.detalle}
            </div>
          </div>
        </div>

        <div className={dv.actionGroup}>
          <div className={dv.right}>
            <div className={`${dv.num} ${item.monto < 0 ? dv.numDanger : dv.numSuccess}`}>
              {item.monto < 0 ? '-' : '+'}{formatCurrency(Math.abs(item.monto))}
            </div>
            {isCompra && (
              <div style={{ marginTop: 2 }}>
                {isPaid ? (
                  <span className={`${dv.badge} ${dv.badgeSuccess}`}><CheckCircle2 size={10} style={{ marginRight: 3 }} /> Pagado</span>
                ) : isPartial ? (
                  <span className={`${dv.badge} ${dv.badgeWarning}`}><Clock size={10} style={{ marginRight: 3 }} /> Parcial (-{formatCurrency(saldo)})</span>
                ) : (
                  <span className={`${dv.badge} ${dv.badgeDanger}`}><AlertCircle size={10} style={{ marginRight: 3 }} /> Pendiente</span>
                )}
              </div>
            )}
          </div>
          {(hasSubItems || isCompra) && (isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />)}
        </div>
      </div>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
          >
            <div className={styles.movementBody}>
              {isCompra && item.originalMovs && item.originalMovs.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <p className={dv.kpiLabel} style={{ margin: 0 }}>Productos retirados</p>
                  {item.originalMovs.map((m: any, idx: number) => (
                    <div key={idx} className={styles.movementSubRow}>
                      <span>{productosMap.get(m.productoId)?.nombre || 'Producto'}</span>
                      <strong>×{m.cantidad || m.entregados || 0}</strong>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <p className={dv.kpiLabel} style={{ margin: 0 }}>Pagos realizados</p>
                {hasSubItems ? (
                  item.subItems.map((sub: any, idx: number) => (
                    <div key={idx} className={styles.movementSubRow}>
                      <span>{new Date(sub.fecha + 'T00:00:00').toLocaleDateString()} — {sub.detalle}</span>
                      <strong style={{ color: 'var(--color-success)' }}>+{formatCurrency(sub.monto)}</strong>
                    </div>
                  ))
                ) : (
                  <span className={dv.mutedCell}>Sin pagos registrados para este movimiento.</span>
                )}
              </div>

              {isCompra && (
                <div className={styles.paceRow}>
                  <span className={dv.kpiLabel} style={{ margin: 0 }}>Resumen</span>
                  <div className={dv.right} style={{ fontSize: 'var(--text-xs)' }}>
                    <div style={{ color: 'var(--color-success)', fontWeight: 700 }}>Pagado: {formatCurrency(totalPagado)}</div>
                    <div style={{ color: saldo > 0 ? 'var(--color-danger)' : 'var(--color-text-muted)', fontWeight: 700 }}>
                      Saldo: {formatCurrency(saldo)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const ExternalVendorDashboard: React.FC<{
  user: Usuario;
  ventas: VentaVendedor[];
  pagos: RegistroPago[];
  gastos: Gasto[];
  remitos: Remito[];
  productosMap: Map<string, Producto>;
  onOpenStockPurchase: () => void;
  onOpenPago: () => void;
}> = ({ user, ventas, pagos, gastos, remitos, productosMap, onOpenStockPurchase, onOpenPago }) => {
  const misVentas = useMemo(() => ventas.filter(v => v.vendedorId === user.id && !v.clienteId), [ventas, user.id]);
  const misRemitos = useMemo(() => remitos.filter(r => r.vendedorId === user.id && !r.clienteId && !r.esAjuste), [remitos, user.id]);

  const { saldoPendiente, historial, retiradosHoy, retiradosAyer } = useMemo(() => {
    let comprado = 0;
    let totalG = 0;
    const historialAgrupado: any[] = [];
    const todayStr = getLocalDateString();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = getLocalDateString(yesterday);
    const hoy: Record<string, number> = {};
    const ayer: Record<string, number> = {};

    const misPagos = pagos.filter(p => p.vendedorId === user.id && !p.clienteId);
    const allLinkedPagoIds = new Set<string>();

    misVentas.forEach(v => {
      let totalVenta = 0;
      const vDate = v.fecha.split('T')[0];
      v.movimientos.forEach(m => {
        const prod = productosMap.get(m.productoId);
        if (prod) {
          const precioEsp = user.preciosEspeciales?.find(p => p.productoId === m.productoId)?.precio;
          const precioFinal = m.precioUnitario || precioEsp || prod.precioReventa || prod.precio;
          totalVenta += m.cantidad * precioFinal;
          if (prod.tipo === TipoProducto.RETORNABLE) {
            if (vDate === todayStr) hoy[prod.nombre] = (hoy[prod.nombre] || 0) + m.cantidad;
            if (vDate === yesterdayStr) ayer[prod.nombre] = (ayer[prod.nombre] || 0) + m.cantidad;
          }
        }
      });
      comprado += totalVenta;
      const pagosDeVenta = misPagos.filter(p => (v.pagoIds || []).includes(p.id) || (p.origen?.tipo === 'VentaVendedor' && p.origen?.id === v.id));
      pagosDeVenta.forEach(p => allLinkedPagoIds.add(p.id));
      historialAgrupado.push({
        id: v.id,
        fecha: v.fecha,
        concepto: 'Compra de Stock (Histórica)',
        monto: -totalVenta,
        detalle: `${v.movimientos.length} productos`,
        type: 'compra',
        originalMovs: v.movimientos,
        subItems: pagosDeVenta.map(p => ({ id: p.id, fecha: p.fecha, monto: p.monto, detalle: `Pago (${p.metodo})`, type: 'pago' })),
      });
    });

    misRemitos.forEach(r => {
      let totalRemito = 0;
      const rDate = r.fecha.split('T')[0];
      const defaultPriceType = user.tipo === TipoVendedor.EXTERNO ? 'reventa' : 'lista';
      r.movimientos.forEach(m => {
        const prod = productosMap.get(m.productoId);
        if (prod) {
          const precioEsp = user.preciosEspeciales?.find(p => p.productoId === m.productoId)?.precio;
          const precioSugerido = defaultPriceType === 'reventa' ? (prod.precioReventa || prod.precio) : prod.precio;
          const precioFinal = m.precioUnitario || precioEsp || precioSugerido;
          totalRemito += m.entregados * precioFinal;
          if (prod.tipo === TipoProducto.RETORNABLE) {
            if (rDate === todayStr) hoy[prod.nombre] = (hoy[prod.nombre] || 0) + m.entregados;
            if (rDate === yesterdayStr) ayer[prod.nombre] = (ayer[prod.nombre] || 0) + m.entregados;
          }
        }
      });
      comprado += totalRemito;
      const pagosDeRemito = misPagos.filter(p => (r.pagoIds || []).includes(p.id) || (p.origen?.tipo === 'Remito' && p.origen?.id === r.id));
      pagosDeRemito.forEach(p => allLinkedPagoIds.add(p.id));
      historialAgrupado.push({
        id: r.id,
        fecha: r.fecha,
        concepto: `Compra de Stock (#${r.puntoVenta}-${r.numero})`,
        monto: -totalRemito,
        detalle: `${r.movimientos.length} productos`,
        type: 'compra',
        originalMovs: r.movimientos,
        subItems: pagosDeRemito.map(p => ({ id: p.id, fecha: p.fecha, monto: p.monto, detalle: `Pago (${p.metodo})`, type: 'pago' })),
      });
    });

    gastos.filter(g => g.vendedorId === user.id).forEach(g => {
      const montoGasto = g.pagos.reduce((sum, p) => sum + p.monto, 0);
      totalG += montoGasto;
      historialAgrupado.push({
        id: g.id,
        fecha: g.fecha,
        concepto: `Gasto Asignado: ${g.concepto}`,
        monto: -montoGasto,
        detalle: g.nroRecibo ? `Recibo: ${g.nroRecibo}` : '-',
        type: 'gasto',
      });
    });

    let totalP = 0;
    misPagos.forEach(p => {
      totalP += p.monto;
      if (!allLinkedPagoIds.has(p.id)) {
        historialAgrupado.push({
          id: p.id,
          fecha: p.fecha,
          concepto: `Pago a Cuenta (${p.metodo})`,
          monto: p.monto,
          detalle: p.concepto || '-',
          type: 'pago',
        });
      }
    });

    historialAgrupado.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
    return { saldoPendiente: (comprado + totalG) - totalP, historial: historialAgrupado, retiradosHoy: hoy, retiradosAyer: ayer };
  }, [misVentas, misRemitos, pagos, gastos, user.id, productosMap, user.preciosEspeciales, user.tipo]);

  return (
    <div className={styles.page}>
      <div className={styles.headerRow}>
        <h2 className={styles.title}>
          Cuenta Corriente: <span className={styles.titleAccent}>{user.nombre}</span>
        </h2>
        <div className={dv.actionGroup}>
          <Button variant="secondary" onClick={onOpenPago}>$ Cargar pago</Button>
          <Button onClick={onOpenStockPurchase}><Plus size={15} /> Registrar retiro</Button>
        </div>
      </div>

      <div className={dv.grid2}>
        <div className={`${styles.cashCard} ${saldoPendiente > 0 ? styles.cashCardDanger : styles.cashCardGreen}`}>
          <p className={styles.cashLabel}>Saldo pendiente (deuda)</p>
          <p className={styles.cashValue}>{formatCurrency(saldoPendiente)}</p>
        </div>

        <Card title="Envases retirados (hoy vs ayer)" compact>
          {Object.keys(retiradosHoy).length > 0 || Object.keys(retiradosAyer).length > 0 ? (
            Array.from(new Set([...Object.keys(retiradosHoy), ...Object.keys(retiradosAyer)])).map(prodName => (
              <div key={prodName} className={styles.paceRow}>
                <span className={dv.primaryCell} style={{ fontSize: 'var(--text-xs)' }}>{prodName}</span>
                <div className={styles.paceCols}>
                  <div>
                    <div className={styles.statsValue}>{retiradosHoy[prodName] || 0}</div>
                    <div className={dv.mutedCell}>Hoy</div>
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--color-text-muted)' }}>{retiradosAyer[prodName] || 0}</div>
                    <div className={dv.mutedCell}>Ayer</div>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className={dv.empty}>Sin retiros</div>
          )}
        </Card>
      </div>

      <div className={dv.container}>
        <h3 className={styles.trayLabel}>Historial de movimientos</h3>
        {historial.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {historial.map(item => (
              <ExternalMovementRow key={item.id} item={item} productosMap={productosMap} />
            ))}
          </div>
        ) : (
          <div className={styles.emptyDashed}>Sin movimientos registrados</div>
        )}
      </div>
    </div>
  );
};

const DashboardView: React.FC<DashboardViewProps> = ({
  remitos,
  productos,
  registrosPago,
  gastos,
  usuarios,
  clientes,
  ventasVendedor,
  empresaSettings,
  causasRecambio,
  planillas,
  movimientosPlanta,
  facturas = [],
  addRemito,
  addGasto,
  addVentaVendedor,
  addCliente,
  addPagoToFactura,
  setCurrentView,
}) => {
  const { user } = useAuth();
  const { showNotification } = useNotification();
  const { updateUsuario, addLog } = useDataStore();

  const handleSopladoAction = () => {
    if (setCurrentView) setCurrentView('plugin_soplado');
  };

  const [isRemitoModalOpen, setIsRemitoModalOpen] = useState(false);
  const [isPagoModalOpen, setIsPagoModalOpen] = useState(false);
  const [ojoMagicoAlert, setOjoMagicoAlert] = useState<string | null>(null);
  const [newRemitoData, setNewRemitoData] = useState<any>(null);
  const [stickyVendedorId, setStickyVendedorId] = useState<string>(user?.id || '');

  useEffect(() => {
    const handleOjoMagicoDone = (e: any) => {
      if (e.detail?.count) {
        setOjoMagicoAlert(`¡Procesamiento finalizado! Se registraron ${e.detail.count} facturas de proveedores automáticamente con la IA.`);
        setTimeout(() => setOjoMagicoAlert(null), 15000);
      }
    };
    window.addEventListener('ojo_magico_done', handleOjoMagicoDone);
    return () => window.removeEventListener('ojo_magico_done', handleOjoMagicoDone);
  }, []);

  const productosMap = useMemo(() => new Map<string, Producto>(productos.map(p => [p.id, p])), [productos]);
  const usuariosMap = useMemo(() => new Map<string, Usuario>(usuarios.map(u => [u.id, u])), [usuarios]);

  const shortName = (name: string) => {
    const prod = productos.find(p => p.nombre === name);
    if (prod?.abreviatura) return prod.abreviatura;
    return name.replace('Bidón ', '').replace(' Retornable', '').replace(' Descartable', '');
  };

  const visibleClientes = useMemo(() => {
    if (user?.tipo === TipoVendedor.EXTERNO) return clientes.filter(c => c.creadoPor === user.id);
    return clientes;
  }, [clientes, user]);

  const handleOpenRemito = useCallback((clienteId?: string) => {
    const lastRemito = [...remitos].sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())[0];
    setNewRemitoData({
      fecha: getLocalDateString(),
      puntoVenta: lastRemito?.puntoVenta || '1',
      numero: '',
      clienteId: clienteId || '',
      movimientos: [{ productoId: '', entregados: 0, recibidos: 0 }],
      pagos: [],
      vendedorId: stickyVendedorId || user?.id,
    });
    setIsRemitoModalOpen(true);
  }, [remitos, user, stickyVendedorId]);

  const handleOpenPago = useCallback(() => {
    setIsPagoModalOpen(true);
  }, []);

  const handleOpenStockPurchase = useCallback(() => {
    setNewRemitoData({
      fecha: getLocalDateString(),
      vendedorId: user?.id,
      clienteId: null,
      puntoVenta: '0001',
      numero: '',
      movimientos: [{ productoId: '', entregados: 1, recibidos: 0 }],
      pagos: [],
    });
    setIsRemitoModalOpen(true);
  }, [user]);

  useEffect(() => {
    const handleGlobalKeys = (e: KeyboardEvent) => {
      if (e.altKey && (e.code === 'KeyN' || e.key === 'n' || e.key === 'N') && !isRemitoModalOpen && !isPagoModalOpen) {
        if (user?.rol === Rol.REPARTIDOR || user?.rol === Rol.ADMINISTRADOR) {
          e.preventDefault();
          handleOpenRemito();
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeys);
    return () => window.removeEventListener('keydown', handleGlobalKeys);
  }, [isRemitoModalOpen, isPagoModalOpen, handleOpenRemito, user]);

  const handleSaveRemito = async (remito: any) => {
    if (!addRemito) return;
    try {
      if (remito.vendedorId) setStickyVendedorId(remito.vendedorId);
      await addRemito(remito);
      showNotification('Remito creado exitosamente', 'success');
      setIsRemitoModalOpen(false);
    } catch {
      showNotification('Error al crear remito', 'error');
    }
  };

  const handleAddClienteWrapper = async (c: any) => {
    if (!addCliente) return '';
    return await addCliente({ ...c, creadoPor: user?.id });
  };

  const returnableProductNames = useMemo(
    () => [...new Set(productos.filter(p => p.tipo === TipoProducto.RETORNABLE).map(p => p.nombre))].sort(),
    [productos]
  );
  const nonReturnableProductNames = useMemo(
    () => [...new Set(productos.filter(p => p.tipo === TipoProducto.DESCARTABLE).map(p => p.nombre))].sort(),
    [productos]
  );
  const productColors = useMemo(() => {
    const colors: { [key: string]: string } = {};
    productos.forEach(p => { colors[p.nombre] = p.color || '#64748b'; });
    return colors;
  }, [productos]);

  const [visibleProducts, setVisibleProducts] = useState<string[]>([]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('dashboard_visible_products');
      const savedList = saved ? JSON.parse(saved) : [];
      if (!Array.isArray(savedList) || savedList.length === 0) {
        setVisibleProducts(returnableProductNames);
        return;
      }
      setVisibleProducts(savedList.filter(name => typeof name === 'string' && returnableProductNames.includes(name)));
    } catch {
      setVisibleProducts(returnableProductNames);
    }
  }, [returnableProductNames]);

  const toggleProductVisibility = (productName: string) => {
    setVisibleProducts(prev => {
      const next = prev.includes(productName) ? prev.filter(p => p !== productName) : [...prev, productName];
      localStorage.setItem('dashboard_visible_products', JSON.stringify(next));
      return next;
    });
  };

  const parseLocalDate = (dateStr: string) => {
    if (!dateStr) return new Date(0);
    const parts = dateStr.split('T')[0].split('-');
    if (parts.length !== 3) return new Date(0);
    const [y, m, d] = parts.map(Number);
    if (isNaN(y) || isNaN(m) || isNaN(d)) return new Date(0);
    return new Date(y, m - 1, d, 0, 0, 0);
  };

  const calculateStatsForPeriod = (remitosToProcess: Remito[], ventasToProcess: VentaVendedor[]) => {
    const byProduct: { [key: string]: number } = {};
    remitosToProcess.forEach(remito => {
      remito.movimientos?.forEach(mov => {
        const producto = productosMap.get(mov.productoId);
        if (producto) byProduct[producto.nombre] = (byProduct[producto.nombre] || 0) + (Number(mov.entregados) || 0);
      });
    });
    ventasToProcess.forEach(venta => {
      venta.movimientos?.forEach(mov => {
        const producto = productosMap.get(mov.productoId);
        if (producto) byProduct[producto.nombre] = (byProduct[producto.nombre] || 0) + (Number(mov.cantidad) || 0);
      });
    });
    return { byProduct };
  };

  const {
    dailyStats,
    yesterdayStats,
    weeklyStats,
    monthlyStats,
    lastMonthStats,
    saldoEfectivo,
    saldoOtros,
    monthlySalesVolumeChartData,
    currentMonthDailySalesData,
    nonReturnableMonthlyData,
    externalVendorsBarData,
    allExternalProducts,
    stockEnCalle,
    vendedoresComisiones,
  } = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const startOfWeek = new Date(today);
    const dayOfWeek = today.getDay();
    startOfWeek.setDate(today.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1));
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const startOfLastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const endOfLastMonth = new Date(today.getFullYear(), today.getMonth(), 0, 23, 59, 59);
    const todayStr = getLocalDateString(today);
    const yesterdayStr = getLocalDateString(yesterday);

    const activeRemitos = remitos.filter(r => !r.esAjuste);
    const dailyRemitos = activeRemitos.filter(r => r.fecha.split('T')[0] === todayStr);
    const yesterdayRemitos = activeRemitos.filter(r => r.fecha.split('T')[0] === yesterdayStr);
    const weeklyRemitos = activeRemitos.filter(r => parseLocalDate(r.fecha) >= startOfWeek);
    const monthlyRemitos = activeRemitos.filter(r => parseLocalDate(r.fecha) >= startOfMonth);
    const lastMonthRemitos = activeRemitos.filter(r => {
      const d = parseLocalDate(r.fecha);
      return d >= startOfLastMonth && d <= endOfLastMonth;
    });

    const dailyVentas = ventasVendedor.filter(v => v.fecha.split('T')[0] === todayStr);
    const yesterdayVentas = ventasVendedor.filter(v => v.fecha.split('T')[0] === yesterdayStr);
    const weeklyVentas = ventasVendedor.filter(v => parseLocalDate(v.fecha) >= startOfWeek);
    const monthlyVentas = ventasVendedor.filter(v => parseLocalDate(v.fecha) >= startOfMonth);
    const lastMonthVentas = ventasVendedor.filter(v => {
      const d = parseLocalDate(v.fecha);
      return d >= startOfLastMonth && d <= endOfLastMonth;
    });

    const comisiones: { nombre: string; monto: number }[] = [];
    usuarios.filter(u => u.rol === Rol.REPARTIDOR && u.tipo === TipoVendedor.INTERNO).forEach(vendedor => {
      let totalComision = 0;
      const comisionesMap = new Map<string, number>();
      vendedor.comisiones?.forEach(c => comisionesMap.set(c.productoId, c.monto));
      monthlyRemitos.filter(r => r.vendedorId === vendedor.id).forEach(r => {
        r.movimientos.forEach(m => {
          totalComision += m.entregados * (comisionesMap.get(m.productoId) || 0);
        });
      });
      if (totalComision > 0) comisiones.push({ nombre: vendedor.nombre, monto: totalComision });
    });

    let sEfectivo = 0;
    let sOtros = 0;
    registrosPago.forEach(pago => {
      if (pago.metodo === MetodoPago.EFECTIVO) sEfectivo += pago.monto || 0;
      else sOtros += pago.monto || 0;
    });
    gastos.forEach(gasto => {
      gasto.pagos.forEach(pago => {
        if (pago.metodo === MetodoPago.EFECTIVO) sEfectivo -= pago.monto || 0;
        else sOtros -= pago.monto || 0;
      });
    });

    const monthlyHistoryData: any[] = [];
    for (let i = 11; i >= 0; i--) {
      const date = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const monthLabel = date.toLocaleString('es-ES', { month: 'short', year: '2-digit' }).toUpperCase();
      const monthObj: any = { name: monthLabel };
      returnableProductNames.forEach(pName => { monthObj[pName] = 0; });

      activeRemitos.forEach(r => {
        const d = parseLocalDate(r.fecha);
        if (d.getFullYear() === date.getFullYear() && d.getMonth() === date.getMonth()) {
          r.movimientos.forEach(m => {
            const prod = productosMap.get(m.productoId);
            if (prod && returnableProductNames.includes(prod.nombre)) monthObj[prod.nombre] += Number(m.entregados) || 0;
          });
        }
      });
      ventasVendedor.forEach(v => {
        const d = parseLocalDate(v.fecha);
        if (d.getFullYear() === date.getFullYear() && d.getMonth() === date.getMonth()) {
          v.movimientos.forEach(m => {
            const prod = productosMap.get(m.productoId);
            if (prod && returnableProductNames.includes(prod.nombre)) monthObj[prod.nombre] += Number(m.cantidad) || 0;
          });
        }
      });
      monthlyHistoryData.push(monthObj);
    }

    const dailyEvolutionData: any[] = [];
    const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    const daysInLastMonth = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
    const maxDays = Math.max(daysInMonth, daysInLastMonth);

    for (let d = 1; d <= maxDays; d++) {
      const dayObj: any = { name: d.toString() };
      returnableProductNames.forEach(pName => {
        dayObj[pName] = 0;
        dayObj[`${pName} Mes Ant`] = 0;
      });
      if (d <= daysInMonth) {
        monthlyRemitos.forEach(r => {
          if (parseLocalDate(r.fecha).getDate() === d) {
            r.movimientos.forEach(m => {
              const prod = productosMap.get(m.productoId);
              if (prod && returnableProductNames.includes(prod.nombre)) dayObj[prod.nombre] += Number(m.entregados) || 0;
            });
          }
        });
        monthlyVentas.forEach(v => {
          if (parseLocalDate(v.fecha).getDate() === d) {
            v.movimientos.forEach(m => {
              const prod = productosMap.get(m.productoId);
              if (prod && returnableProductNames.includes(prod.nombre)) dayObj[prod.nombre] += Number(m.cantidad) || 0;
            });
          }
        });
      }
      if (d <= daysInLastMonth) {
        lastMonthRemitos.forEach(r => {
          if (parseLocalDate(r.fecha).getDate() === d) {
            r.movimientos.forEach(m => {
              const prod = productosMap.get(m.productoId);
              if (prod && returnableProductNames.includes(prod.nombre)) dayObj[`${prod.nombre} Mes Ant`] += Number(m.entregados) || 0;
            });
          }
        });
        lastMonthVentas.forEach(v => {
          if (parseLocalDate(v.fecha).getDate() === d) {
            v.movimientos.forEach(m => {
              const prod = productosMap.get(m.productoId);
              if (prod && returnableProductNames.includes(prod.nombre)) dayObj[`${prod.nombre} Mes Ant`] += Number(m.cantidad) || 0;
            });
          }
        });
      }
      dailyEvolutionData.push(dayObj);
    }

    const nonReturnableMonthlyData = nonReturnableProductNames.map(pName => {
      const prod = productos.find(p => p.nombre === pName);
      let totalActual = 0;
      let totalAnterior = 0;
      monthlyRemitos.forEach(r => r.movimientos.forEach(m => { if (m.productoId === prod?.id) totalActual += m.entregados; }));
      monthlyVentas.forEach(v => v.movimientos.forEach(m => { if (m.productoId === prod?.id) totalActual += m.cantidad; }));
      lastMonthRemitos.forEach(r => r.movimientos.forEach(m => { if (m.productoId === prod?.id) totalAnterior += m.entregados; }));
      lastMonthVentas.forEach(v => v.movimientos.forEach(m => { if (m.productoId === prod?.id) totalAnterior += m.cantidad; }));
      return { name: shortName(pName), actual: totalActual, anterior: totalAnterior, color: prod?.color || '#0284c7' };
    }).filter(d => d.actual > 0 || d.anterior > 0);

    const externalSalesMap = new Map<string, Record<string, number>>();
    const allExternalProducts = new Set<string>();
    const processExternalSale = (vendedorId: string, movimientos: any[]) => {
      const vendor = usuariosMap.get(vendedorId);
      if (vendor?.tipo === TipoVendedor.EXTERNO) {
        if (!externalSalesMap.has(vendor.nombre)) externalSalesMap.set(vendor.nombre, {});
        const vData = externalSalesMap.get(vendor.nombre)!;
        movimientos.forEach(m => {
          const prod = productosMap.get(m.productoId);
          if (prod) {
            const pName = prod.abreviatura || shortName(prod.nombre);
            const cant = Number(m.cantidad || m.entregados) || 0;
            if (cant > 0) {
              vData[pName] = (vData[pName] || 0) + cant;
              allExternalProducts.add(pName);
            }
          }
        });
      }
    };
    monthlyVentas.forEach(v => processExternalSale(v.vendedorId, v.movimientos));
    monthlyRemitos.forEach(r => processExternalSale(r.vendedorId, r.movimientos));

    const externalVendorsBarData = Array.from(externalSalesMap.entries())
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => {
        const totalA = Object.keys(a).filter(k => k !== 'name').reduce((sum, k) => sum + ((a as any)[k] as number), 0);
        const totalB = Object.keys(b).filter(k => k !== 'name').reduce((sum, k) => sum + ((b as any)[k] as number), 0);
        return totalB - totalA;
      });

    const counts: Record<string, number> = {};
    remitos.forEach(r => r.movimientos.forEach(m => {
      const p = productosMap.get(m.productoId);
      if (p && (p.tipo === TipoProducto.RETORNABLE || p.tipo === TipoProducto.EQUIPO)) {
        counts[p.nombre] = (counts[p.nombre] || 0) + (m.entregados - m.recibidos);
      }
    }));

    return {
      dailyStats: calculateStatsForPeriod(dailyRemitos, dailyVentas),
      yesterdayStats: calculateStatsForPeriod(yesterdayRemitos, yesterdayVentas),
      weeklyStats: calculateStatsForPeriod(weeklyRemitos, weeklyVentas),
      monthlyStats: calculateStatsForPeriod(monthlyRemitos, monthlyVentas),
      lastMonthStats: calculateStatsForPeriod(lastMonthRemitos, lastMonthVentas),
      saldoEfectivo: sEfectivo,
      saldoOtros: sOtros,
      monthlySalesVolumeChartData: monthlyHistoryData,
      currentMonthDailySalesData: dailyEvolutionData,
      nonReturnableMonthlyData,
      externalVendorsBarData,
      allExternalProducts: Array.from(allExternalProducts),
      stockEnCalle: Object.entries(counts).filter(([, val]) => val !== 0).sort((a, b) => b[1] - a[1]),
      vendedoresComisiones: comisiones,
    };
  }, [remitos, productos, registrosPago, gastos, ventasVendedor, productosMap, usuariosMap, returnableProductNames, nonReturnableProductNames, usuarios, movimientosPlanta]);

  const [mapMarkers, setMapMarkers] = useState<{ lat: number; lng: number; title: string }[]>([]);
  const [todayName, setTodayName] = useState<string>('');
  const [routeLine, setRouteLine] = useState<{ lat: number; lng: number }[]>([]);
  const [isOptimized, setIsOptimized] = useState(false);
  const [isEditingLayout, setIsEditingLayout] = useState(false);

  const defaultLayout = [
    { id: 'plugin_soplado', visible: true, span: 4 },
    { id: 'caja_efectivo', visible: true, span: 2 },
    { id: 'caja_bancos', visible: true, span: 2 },
    { id: 'entregas_consolidadas', visible: true, span: 4 },
    { id: 'evolucion_diaria', visible: true, span: 3 },
    { id: 'stock_planta', visible: true, span: 1 },
    { id: 'stock_calle', visible: true, span: 1 },
    { id: 'volumen_ventas', visible: true, span: 2 },
    { id: 'ventas_descartables', visible: true, span: 1 },
    { id: 'comisiones', visible: true, span: 1 },
    { id: 'vendedores_externos', visible: true, span: 1 },
    { id: 'ruta_reparto', visible: true, span: 4 },
  ];
  const [layout, setLayout] = useState(defaultLayout);

  useEffect(() => {
    if (!user || user.rol !== Rol.ADMINISTRADOR) return;
    const defaultWithPlugins = [...defaultLayout];
    plugins.forEach(plugin => {
      if (hasPluginDashboardWidget(plugin) && !defaultWithPlugins.some(w => w.id === `plugin_${plugin.id}`)) {
        defaultWithPlugins.push({ id: `plugin_${plugin.id}`, visible: true, span: 4 });
      }
    });

    if (user.dashboardLayout) {
      try {
        const parsed = typeof user.dashboardLayout === 'string' ? JSON.parse(user.dashboardLayout) : user.dashboardLayout;
        const merged = defaultWithPlugins.map(def => {
          const found = parsed.find((p: any) => p.id === def.id);
          return found ? { ...def, ...found, span: found.span || def.span } : def;
        });
        const ordered = parsed.map((p: any) => merged.find(m => m.id === p.id)).filter(Boolean);
        const missing = merged.filter(m => !ordered.find((o: any) => o.id === m.id));
        setLayout([...ordered, ...missing]);
      } catch (e) {
        console.error('Error parsing dashboard layout', e);
      }
    } else {
      setLayout(defaultWithPlugins);
    }
  }, [user?.id, user?.rol, user?.dashboardLayout]);

  const handleSaveLayout = async () => {
    try {
      if (!user || user.rol !== Rol.ADMINISTRADOR) return;
      setIsEditingLayout(false);
      await updateUsuario({ ...user, dashboardLayout: layout });
      showNotification('Layout guardado en la base de datos.', 'success');
    } catch {
      showNotification('Error guardando layout.', 'error');
    }
  };

  const toggleWidgetVisibility = (id: string) => {
    setLayout(prev => prev.map(w => w.id === id ? { ...w, visible: !w.visible } : w));
  };

  const updateWidgetSpan = (id: string, newSpan: number) => {
    if (newSpan < 1 || newSpan > 4) return;
    setLayout(prev => prev.map(w => w.id === id ? { ...w, span: newSpan } : w));
  };

  const spanClasses: Record<number, string> = {
    1: styles.span1,
    2: styles.span2,
    3: styles.span3,
    4: styles.span4,
  };

  useEffect(() => {
    const days = [DiaSemana.DOMINGO, DiaSemana.LUNES, DiaSemana.MARTES, DiaSemana.MIERCOLES, DiaSemana.JUEVES, DiaSemana.VIERNES, DiaSemana.SABADO];
    const name = days[new Date().getDay()];
    setTodayName(name);
    const markers: { lat: number; lng: number; title: string }[] = [];
    if (empresaSettings?.lat && empresaSettings?.lng) {
      markers.push({ lat: empresaSettings.lat, lng: empresaSettings.lng, title: 'Fábrica' });
    }
    clientes.forEach(cliente => {
      cliente.sucursales.forEach(sucursal => {
        if (sucursal.diasReparto?.includes(name) && sucursal.lat && sucursal.lng) {
          markers.push({ lat: sucursal.lat, lng: sucursal.lng, title: `${cliente.nombre} (${sucursal.nombre})` });
        }
      });
    });
    setMapMarkers(markers);
  }, [clientes, empresaSettings]);

  const optimizeRoute = () => {
    if (mapMarkers.length < 2) return;
    const depot = mapMarkers[0];
    const unvisited = mapMarkers.slice(1);
    const optimizedPath = [{ lat: depot.lat, lng: depot.lng }];
    const orderedMarkers = [depot];
    let current = depot;

    while (unvisited.length > 0) {
      let nearestIdx = -1;
      let minDist = Infinity;
      for (let i = 0; i < unvisited.length; i++) {
        const d = Math.hypot(current.lat - unvisited[i].lat, current.lng - unvisited[i].lng);
        if (d < minDist) { minDist = d; nearestIdx = i; }
      }
      if (nearestIdx !== -1) {
        const nearest = unvisited.splice(nearestIdx, 1)[0];
        optimizedPath.push({ lat: nearest.lat, lng: nearest.lng });
        orderedMarkers.push(nearest);
        current = nearest;
      }
    }
    optimizedPath.push({ lat: depot.lat, lng: depot.lng });
    setMapMarkers(orderedMarkers);
    setRouteLine(optimizedPath);
    setIsOptimized(true);
  };

  const PIE_COLORS = ['#0284c7', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

  if (!user) return <div className={dv.empty}>Cargando perfil...</div>;

  if (user.rol === Rol.REPARTIDOR) {
    return (
      <>
        {user.tipo === TipoVendedor.INTERNO && (
          <InternalVendorDashboard
            user={user}
            remitos={remitos}
            productosMap={productosMap}
            planillas={planillas}
            clientes={clientes}
            onOpenRemito={handleOpenRemito}
          />
        )}
        {user.tipo === TipoVendedor.EXTERNO && (
          <ExternalVendorDashboard
            user={user}
            ventas={ventasVendedor}
            pagos={registrosPago}
            gastos={gastos}
            remitos={remitos}
            productosMap={productosMap}
            onOpenStockPurchase={handleOpenStockPurchase}
            onOpenPago={handleOpenPago}
          />
        )}

        {isRemitoModalOpen && (
          <Modal isOpen={isRemitoModalOpen} onClose={() => setIsRemitoModalOpen(false)}>
            <RemitoForm
              remito={newRemitoData}
              clientes={visibleClientes}
              vendedores={usuarios}
              productos={productos}
              currentUser={user}
              onSave={handleSaveRemito}
              onAddCliente={handleAddClienteWrapper}
              onClose={() => setIsRemitoModalOpen(false)}
              remitos={remitos}
              registrosPago={registrosPago}
              causasRecambio={causasRecambio}
              facturas={facturas}
              onAddPagoToFactura={addPagoToFactura}
            />
          </Modal>
        )}

        {isPagoModalOpen && (
          <Modal isOpen={isPagoModalOpen} onClose={() => setIsPagoModalOpen(false)}>
            <CajaUnifiedForm
              initialType="VENTA"
              productos={productos}
              clientes={visibleClientes}
              vendedores={usuarios}
              currentUser={user}
              remitos={remitos}
              registrosPago={registrosPago}
              causasRecambio={[]}
              onSaveRemito={handleSaveRemito}
              onSaveGasto={addGasto}
              onAddCliente={handleAddClienteWrapper}
              onClose={() => setIsPagoModalOpen(false)}
            />
          </Modal>
        )}
      </>
    );
  }

  if (user.rol === Rol.SOPLADOR) {
    const sopladoPlugin = plugins.find(p => p.id === 'soplado');
    const isEnabled = sopladoPlugin ? isPluginEnabled(sopladoPlugin, empresaSettings) : false;
    const Widget = isEnabled && sopladoPlugin ? getPluginDashboardWidget(sopladoPlugin) : null;

    return (
      <div className={styles.page}>
        <header className={styles.headerRow}>
          <div>
            <h1 className={styles.title}>Panel de Especialista</h1>
            <p className={styles.subtitle}>Bienvenido, {user.nombre}</p>
          </div>
          <div className={styles.datePill}>
            <Calendar size={15} style={{ color: 'var(--color-brand-600)' }} />
            <span>{format(new Date(), "EEEE, d 'de' MMMM", { locale: es })}</span>
          </div>
        </header>

        {isEnabled && Widget ? (
          <PluginErrorBoundary
            pluginName={sopladoPlugin?.name || 'Módulo'}
            onCatch={(error) => {
              if (addLog) {
                addLog({
                  level: LogLevel.ERROR,
                  message: `Falló widget Especialista (Soplado): ${error.message}`,
                  details: 'Error detectado en cargador de widget Especialista en DashboardView',
                }).catch(() => {});
              }
            }}
          >
            <React.Suspense fallback={<div className={dv.empty}>Cargando módulo...</div>}>
              <Widget onAction={handleSopladoAction} />
            </React.Suspense>
          </PluginErrorBoundary>
        ) : (
          <div className={`${dv.banner} ${dv.bannerWarning}`}>
            <AlertTriangle size={18} style={{ flexShrink: 0 }} />
            <span>El módulo requerido está desactivado. Contacte al administrador.</span>
          </div>
        )}
      </div>
    );
  }

  const pluginWidgets: Record<string, React.ReactNode> = {};
  if (user.rol === Rol.ADMINISTRADOR) {
    plugins.forEach(plugin => {
      if (hasPluginDashboardWidget(plugin)) {
        const enabled = isPluginEnabled(plugin, empresaSettings);
        const Widget = enabled ? getPluginDashboardWidget(plugin) : null;
        if (enabled && Widget) {
          pluginWidgets[`plugin_${plugin.id}`] = (
            <PluginErrorBoundary
              pluginName={plugin.name}
              onCatch={(error) => {
                if (addLog) {
                  addLog({
                    level: LogLevel.ERROR,
                    message: `Falló widget ${plugin.name}: ${error.message}`,
                    details: `Error en plugin widget de dashboard: ${plugin.id}`,
                  }).catch(() => {});
                }
              }}
            >
              <React.Suspense fallback={<div className={dv.mutedCell}>Cargando widget...</div>}>
                <Widget />
              </React.Suspense>
            </PluginErrorBoundary>
          );
        }
      }
    });
  }

  const isWidgetEnabled = (id: string) => (id.startsWith('plugin_') ? pluginWidgets[id] !== undefined : true);

  const widgets: Record<string, React.ReactNode> = {
    ...pluginWidgets,
    caja_efectivo: (
      <div className={`${styles.cashCard} ${styles.cashCardGreen}`}>
        <p className={styles.cashLabel}>Efectivo total</p>
        <p className={styles.cashValue}>{formatCurrency(saldoEfectivo)}</p>
      </div>
    ),
    caja_bancos: (
      <div className={styles.cashCard}>
        <p className={styles.cashLabel}>Caja virtual / bancos</p>
        <p className={styles.cashValue}>{formatCurrency(saldoOtros)}</p>
      </div>
    ),
    entregas_consolidadas: (
      <div>
        <h2 className={styles.trayLabel}>Entregas consolidadas</h2>
        <div className={styles.metricsGrid}>
          <StatsCard title="Hoy" stats={dailyStats} productos={productos} />
          <StatsCard title="Ayer" stats={yesterdayStats} productos={productos} />
          <StatsCard title="Esta Semana" stats={weeklyStats} productos={productos} />
          <StatsCard title="Este Mes" stats={monthlyStats} productos={productos} />
          <StatsCard title="Mes Anterior" stats={lastMonthStats} productos={productos} />
        </div>
      </div>
    ),
    evolucion_diaria: (
      <Card title="Evolución diaria (mes actual vs anterior)">
        <div className={styles.chartControls}>
          <div className={styles.chartHeader}>
            <span className={dv.kpiLabel} style={{ margin: 0 }}>Filtro de productos</span>
            <div className={styles.legendHint}>
              <span><span className={styles.legendLine} />Mes actual</span>
              <span><span className={styles.legendDashed} />Mes anterior</span>
            </div>
          </div>
          <div className={styles.chipRow}>
            {returnableProductNames.map(name => {
              const isVisible = visibleProducts.includes(name);
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => toggleProductVisibility(name)}
                  className={`${styles.productChip} ${isVisible ? styles.productChipActive : ''}`}
                  style={isVisible ? { backgroundColor: productColors[name], borderColor: productColors[name] } : undefined}
                >
                  <span className={styles.productDot} />
                  {shortName(name)}
                </button>
              );
            })}
          </div>
        </div>
        <div className={styles.chartBox}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={currentMonthDailySalesData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(128, 128, 128, 0.12)" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => `Día ${l}`} />
              <Legend iconType="circle" />
              {returnableProductNames.filter(name => visibleProducts.includes(name)).flatMap(name => [
                <Line key={`${name}-act`} type="monotone" dataKey={name} stroke={productColors[name]} strokeWidth={2.5} dot={false} name={shortName(name)} />,
                <Line key={`${name}-ant`} type="monotone" dataKey={`${name} Mes Ant`} stroke={productColors[name]} strokeWidth={2} strokeDasharray="5 5" dot={false} name={`${shortName(name)} (Ant)`} opacity={0.45} />,
              ])}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
    ),
    stock_planta: (
      <Card title="Stock en planta">
        <div className={styles.scrollBox}>
          {productos.filter(p => p.tipo === TipoProducto.RETORNABLE || p.tipo === TipoProducto.DESCARTABLE).length > 0 ? (
            <table className={styles.miniTable}>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Llenos</th>
                  <th>Vacíos</th>
                </tr>
              </thead>
              <tbody>
                {productos
                  .filter(p => p.tipo === TipoProducto.RETORNABLE || p.tipo === TipoProducto.DESCARTABLE)
                  .map(p => (
                    <tr key={p.id}>
                      <td>{p.abreviatura || p.nombre}</td>
                      <td style={{ fontWeight: 700, color: 'var(--color-brand-600)' }}>{p.stockPlanta || 0}</td>
                      <td style={{ fontWeight: 700, color: 'var(--color-warning)' }}>
                        {p.tipo === TipoProducto.RETORNABLE ? (p.stockEnvases || 0) : '-'}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          ) : (
            <div className={dv.empty}>Sin productos</div>
          )}
        </div>
      </Card>
    ),
    stock_calle: (
      <Card title="Stock en clientes">
        <div className={styles.scrollBox}>
          {stockEnCalle.length > 0 ? (
            <table className={styles.miniTable}>
              <tbody>
                {stockEnCalle.map(([name, count]) => (
                  <tr key={name}>
                    <td>{shortName(name)}</td>
                    <td style={{ fontWeight: 700, color: 'var(--color-brand-600)' }}>{count.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className={dv.empty}>Sin stock pendiente</div>
          )}
        </div>
      </Card>
    ),
    volumen_ventas: (
      <Card title="Volumen de ventas (12 meses)">
        <div className={styles.chartBox}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={monthlySalesVolumeChartData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(128, 128, 128, 0.12)" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend iconType="circle" />
              {returnableProductNames.filter(name => visibleProducts.includes(name)).map(name => (
                <Line key={name} type="monotone" dataKey={name} stroke={productColors[name]} strokeWidth={2.5} dot={{ r: 3 }} name={shortName(name)} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
    ),
    ventas_descartables: (
      <Card title="Ventas descartables">
        <div className={styles.chartBox}>
          {nonReturnableMonthlyData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={nonReturnableMonthlyData} layout="vertical" margin={{ left: 10, right: 10, top: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgba(128, 128, 128, 0.12)" />
                <XAxis type="number" hide />
                <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 10 }} width={76} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend verticalAlign="top" height={32} />
                <Area dataKey="actual" name="Mes Actual" stroke="#0284c7" fill="#0284c7" fillOpacity={0.5} />
                <Area dataKey="anterior" name="Mes Anterior" stroke="#94a3b8" fill="#94a3b8" fillOpacity={0.25} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className={dv.empty}>Sin ventas descartables</div>
          )}
        </div>
      </Card>
    ),
    comisiones: (
      <Card title="Comisiones vendedores">
        <div className={styles.scrollBox}>
          {vendedoresComisiones.length > 0 ? (
            <table className={styles.miniTable}>
              <tbody>
                {vendedoresComisiones.map(v => (
                  <tr key={v.nombre}>
                    <td>{v.nombre}</td>
                    <td style={{ fontWeight: 700, color: 'var(--color-success)' }}>{formatCurrency(v.monto)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className={dv.empty}>Sin comisiones este mes</div>
          )}
        </div>
      </Card>
    ),
    vendedores_externos: (
      <Card title="Vendedores externos">
        <div className={styles.chartBox}>
          {externalVendorsBarData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={externalVendorsBarData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(128, 128, 128, 0.15)" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend verticalAlign="bottom" height={32} iconType="circle" />
                {allExternalProducts.map((pName, index) => (
                  <Bar
                    key={pName}
                    dataKey={pName}
                    stackId="a"
                    fill={PIE_COLORS[index % PIE_COLORS.length]}
                    radius={index === allExternalProducts.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className={dv.empty}>Sin ventas externas</div>
          )}
        </div>
      </Card>
    ),
    ruta_reparto: (
      <Card title={`Ruta de reparto: ${todayName}`}>
        {mapMarkers.length > 0 ? (
          <>
            <div className={styles.mapHeader}>
              <span className={dv.mutedCell}>{mapMarkers.length} puntos georreferenciados</span>
              <Button size="sm" variant={isOptimized ? 'secondary' : 'primary'} onClick={optimizeRoute}>
                {isOptimized ? 'Ruta optimizada' : 'Optimizar recorrido'}
              </Button>
            </div>
            <LeafletMap markers={mapMarkers} height="420px" route={routeLine} />
          </>
        ) : (
          <div className={styles.emptyMap}>Sin repartos hoy</div>
        )}
      </Card>
    ),
  };

  const visibleLayout = layout.filter(item => (item.visible || isEditingLayout) && isWidgetEnabled(item.id));

  return (
    <div className={styles.page}>
      {ojoMagicoAlert && (
        <div className={`${dv.banner} ${dv.bannerSuccess}`} role="alert">
          <span><strong>¡Éxito!</strong> {ojoMagicoAlert}</span>
          <button type="button" className={styles.alertClose} onClick={() => setOjoMagicoAlert(null)} aria-label="Cerrar alerta">
            <X size={16} />
          </button>
        </div>
      )}

      <div className={styles.headerRow}>
        <h1 className={styles.title}>Dashboard Operativo</h1>
        <Button
          variant={isEditingLayout ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => (isEditingLayout ? handleSaveLayout() : setIsEditingLayout(true))}
        >
          {isEditingLayout ? <><X size={14} /> Guardar edición</> : <><Settings2 size={14} /> Personalizar</>}
        </Button>
      </div>

      <AnimatePresence>
        {isEditingLayout && layout.some(w => !w.visible && isWidgetEnabled(w.id)) && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className={styles.hiddenTray}
          >
            <p className={styles.trayLabel}>Widgets ocultos</p>
            <div className={styles.chipRow}>
              {layout.filter(w => !w.visible && isWidgetEnabled(w.id)).map(w => (
                <Button key={w.id} variant="secondary" size="sm" onClick={() => toggleWidgetVisibility(w.id)}>
                  <Plus size={13} /> {w.id.replace(/_/g, ' ').toUpperCase()}
                </Button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ReactSortable
        list={visibleLayout}
        setList={(newList) => {
          const updated = layout.map(item => {
            const found = newList.find(n => n.id === item.id);
            return found ? { ...item, span: found.span } : item;
          });
          const sorted = [...updated].sort((a, b) => {
            const indexA = newList.findIndex(n => n.id === a.id);
            const indexB = newList.findIndex(n => n.id === b.id);
            if (indexA === -1 && indexB === -1) return 0;
            if (indexA === -1) return 1;
            if (indexB === -1) return -1;
            return indexA - indexB;
          });
          setLayout(sorted);
        }}
        className={styles.widgetGrid}
        animation={200}
        disabled={!isEditingLayout}
        ghostClass={styles.ghostCard}
        handle=".drag-handle"
      >
        {visibleLayout.map((item) => (
          <div
            key={item.id}
            className={`${styles.widgetWrap} ${spanClasses[item.span || 1]} ${!item.visible ? styles.widgetHidden : ''}`}
          >
            {isEditingLayout && (
              <div className={styles.editControls}>
                <div className={styles.spanStepper}>
                  <button
                    type="button"
                    className={styles.stepBtn}
                    onClick={() => updateWidgetSpan(item.id, (item.span || 1) - 1)}
                    disabled={(item.span || 1) <= 1}
                    title="Reducir ancho"
                  >
                    -
                  </button>
                  <span className={styles.stepValue}>{item.span || 1}/4</span>
                  <button
                    type="button"
                    className={styles.stepBtn}
                    onClick={() => updateWidgetSpan(item.id, (item.span || 1) + 1)}
                    disabled={(item.span || 1) >= 4}
                    title="Aumentar ancho"
                  >
                    +
                  </button>
                </div>
                <button
                  type="button"
                  className={styles.visBtn}
                  onClick={() => toggleWidgetVisibility(item.id)}
                  title={item.visible ? 'Ocultar widget' : 'Mostrar widget'}
                >
                  {item.visible ? <X size={14} /> : <Plus size={14} />}
                </button>
              </div>
            )}

            {isEditingLayout && (
              <div className={`drag-handle ${styles.dragOverlay}`}>
                <span className={styles.dragBadge}>Arrastrar para mover</span>
              </div>
            )}

            <div className={`${styles.widgetInner} ${isEditingLayout ? styles.noPointer : ''}`}>
              {widgets[item.id]}
            </div>
          </div>
        ))}
      </ReactSortable>
    </div>
  );
};

export default DashboardView;
