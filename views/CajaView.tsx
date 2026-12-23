import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  RegistroPago,
  Gasto,
  Cliente,
  Usuario,
  Remito,
  VentaVendedor,
  Factura,
  Producto,
  MetodoPago,
  TipoVendedor,
  CombinedMovement,
} from '../types';
import plugins, { isPluginEnabled } from '../plugins';
import Modal from '../components/Modal';
import { Button, Card, Input } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';
import styles from './CajaView.module.css';
import { formatCurrency } from '../src/shared/utils';
import { useNotification } from '../context/NotificationContext';
import CajaUnifiedForm from '../components/CajaUnifiedForm';
import RemitoForm from '../components/RemitoForm';
import { getLocalDateString } from '../utils/dateUtils';
import MarkdownPreview from '../components/ui/MarkdownPreview';

interface CajaViewProps {
  registrosPago: RegistroPago[];
  gastos: Gasto[];
  clientes: Cliente[];
  vendedores: Usuario[];
  remitos: Remito[];
  facturas: Factura[];
  ventasVendedor: VentaVendedor[];
  productos: Producto[];
  dataStore?: any;
  addPagoManual: (pagoData: {
    fecha: string;
    clienteId?: string;
    vendedorId?: string;
    concepto?: string;
    pagos: any[];
  }) => Promise<void>;
  addGasto: (gasto: Omit<Gasto, 'id'>) => Promise<void>;
  addVentaVendedor: (venta: any) => Promise<void>;
  addRemito: (remito: any) => Promise<void>;
  addCliente: (cliente: any) => Promise<string>;
  updateRegistroPago: (updatedPago: RegistroPago) => Promise<void>;
  updateGasto: (updatedGasto: Gasto) => Promise<void>;
  deleteRegistroPago: (pagoId: string) => Promise<void>;
  deleteGasto: (gastoId: string) => Promise<void>;
  updateRemito: (remito: Remito & { pagos?: any[] }) => Promise<void>;
  updateVentaVendedor: (venta: VentaVendedor & { pagos?: any[] }) => Promise<void>;
  currentUser: Usuario | null;
}

const CajaView: React.FC<CajaViewProps> = ({
  registrosPago,
  gastos,
  clientes,
  vendedores,
  remitos,
  facturas,
  ventasVendedor,
  productos,
  dataStore,
  addGasto,
  addRemito,
  addCliente,
  deleteRegistroPago,
  deleteGasto,
  updateRemito,
  currentUser,
}) => {
  const [isActionModalOpen, setIsActionModalOpen] = useState(false);
  const [actionInitialType, setActionInitialType] = useState<'VENTA' | 'COBRO' | 'GASTO'>('VENTA');
  const [isRemitoModalOpen, setIsRemitoModalOpen] = useState(false);
  const [isLegacyModalOpen, setIsLegacyModalOpen] = useState(false);
  const [remitoModalData, setRemitoModalData] = useState<any>(null);
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const { showNotification } = useNotification();
  const [movimientoParaBorrar, setMovimientoParaBorrar] = useState<CombinedMovement | null>(null);

  const [dateFilter, setDateFilter] = useState({ from: '', to: '' });
  const [hideCtaCte, setHideCtaCte] = useState(true);
  const [itemsLimit, setItemsLimit] = useState(50);

  const clientesMap = useMemo(() => new Map(clientes.map(c => [c.id, c])), [clientes]);
  const vendedoresMap = useMemo(() => new Map(vendedores.map(v => [v.id, v])), [vendedores]);
  const remitosMap = useMemo(() => new Map(remitos.map(r => [r.id, r])), [remitos]);
  const ventasVendedorMap = useMemo(() => new Map(ventasVendedor.map(v => [v.id, v])), [ventasVendedor]);
  const facturasMap = useMemo(() => new Map(facturas.map(f => [f.id, f])), [facturas]);
  const productosMap = useMemo(() => new Map(productos.map(p => [p.id, p])), [productos]);

  const getRemitoTotal = useCallback((r: Remito) => {
    if (r.esAjuste) return 0;
    let total = 0;
    const defaultPriceType = r.vendedorId && vendedores.find(v => v.id === r.vendedorId)?.tipo === TipoVendedor.EXTERNO
      ? 'reventa'
      : 'lista';

    r.movimientos?.forEach(m => {
      const p = productosMap.get(m.productoId);
      if (p) {
        const precioEsp = r.clienteId
          ? clientes.find(c => c.id === r.clienteId)?.preciosEspeciales?.find(pe => pe.productoId === m.productoId)?.precio
          : undefined;
        const precioSugerido = defaultPriceType === 'reventa' ? (p.precioReventa || p.precio) : p.precio;
        const precioFinal = m.precioUnitario || precioEsp || precioSugerido;
        total += m.entregados * precioFinal;
      }
    });
    return total;
  }, [productosMap, vendedores, clientes]);

  const handleAddQuickClient = async (clienteData: any) => {
    try {
      const id = await addCliente(clienteData);
      showNotification('Cliente creado.', 'success');
      return id;
    } catch {
      showNotification('Error al crear cliente.', 'error');
      return '';
    }
  };

  const handleSaveRemito = async (data: any, preventClose: boolean = false) => {
    try {
      if (data.id) {
        await updateRemito(data);
        showNotification('Remito/Venta actualizado.', 'success');
        setIsRemitoModalOpen(false);
        setIsActionModalOpen(false);
      } else {
        await addRemito(data);
        showNotification('Remito/Venta registrado.', 'success');
        if (!preventClose) {
          setIsRemitoModalOpen(false);
          setIsActionModalOpen(false);
        }
      }
    } catch (e) {
      console.error(e);
      showNotification('Error al guardar venta.', 'error');
    }
  };

  const openActionModal = useCallback((type: 'VENTA' | 'COBRO' | 'GASTO' = 'VENTA') => {
    setActionInitialType(type);
    setIsActionModalOpen(true);
  }, []);

  useEffect(() => {
    const handleGlobalKeys = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 'v' || e.key === 'V') && !isActionModalOpen && !isRemitoModalOpen) {
        e.preventDefault();
        openActionModal('VENTA');
      } else if (e.altKey && (e.key === 'c' || e.key === 'C') && !isActionModalOpen && !isRemitoModalOpen) {
        e.preventDefault();
        openActionModal('COBRO');
      } else if (e.altKey && (e.key === 'g' || e.key === 'G') && !isActionModalOpen && !isRemitoModalOpen) {
        e.preventDefault();
        openActionModal('GASTO');
      } else if (e.altKey && (e.key === 'n' || e.key === 'N') && !isActionModalOpen && !isRemitoModalOpen) {
        e.preventDefault();
        openActionModal('VENTA');
      }
    };
    window.addEventListener('keydown', handleGlobalKeys);
    return () => window.removeEventListener('keydown', handleGlobalKeys);
  }, [isActionModalOpen, isRemitoModalOpen, openActionModal]);

  const extraMovementsFromPlugins = useMemo(() => {
    let extra: CombinedMovement[] = [];
    plugins.filter(p => isPluginEnabled(p, dataStore?.empresaSettings)).forEach(plugin => {
      if (plugin.getCajaMovements) {
        extra = [...extra, ...plugin.getCajaMovements(dataStore)];
      }
    });
    return extra;
  }, [dataStore]);

  const todayStr = useMemo(() => getLocalDateString(), []);
  const dailyBalances = useMemo(() => {
    const dailyPagos = registrosPago.filter(p => p.fecha === todayStr);
    const dailyGastos = gastos.filter(g => g.fecha === todayStr);
    const dailyExtra = extraMovementsFromPlugins.filter(m => m.fecha === todayStr);

    const balancesPorMetodo = (Object.values(MetodoPago) as MetodoPago[]).reduce((acc, metodo) => {
      acc[metodo] = 0;
      return acc;
    }, {} as Record<MetodoPago, number>);

    dailyPagos.forEach(p => { balancesPorMetodo[p.metodo] += p.monto; });
    dailyGastos.forEach(g => g.pagos.forEach(p => { balancesPorMetodo[p.metodo] -= p.monto; }));
    dailyExtra.forEach(m => {
      m.pagos.forEach(p => {
        if (m.type === 'ingreso') balancesPorMetodo[p.metodo] += p.monto;
        else balancesPorMetodo[p.metodo] -= p.monto;
      });
    });

    const total = Object.values(balancesPorMetodo).reduce((sum, monto) => sum + monto, 0);
    return { ...balancesPorMetodo, total };
  }, [registrosPago, gastos, extraMovementsFromPlugins, todayStr]);

  const totalBalances = useMemo(() => {
    const balancesPorMetodo = (Object.values(MetodoPago) as MetodoPago[]).reduce((acc, metodo) => {
      acc[metodo] = 0;
      return acc;
    }, {} as Record<MetodoPago, number>);

    registrosPago.forEach(p => { balancesPorMetodo[p.metodo] += p.monto; });
    gastos.forEach(g => g.pagos.forEach(p => { balancesPorMetodo[p.metodo] -= p.monto; }));
    extraMovementsFromPlugins.forEach(m => {
      m.pagos.forEach(p => {
        if (m.type === 'ingreso') balancesPorMetodo[p.metodo] += p.monto;
        else balancesPorMetodo[p.metodo] -= p.monto;
      });
    });

    const total = Object.values(balancesPorMetodo).reduce((sum, monto) => sum + monto, 0);
    return { ...balancesPorMetodo, total };
  }, [registrosPago, gastos, extraMovementsFromPlugins]);

  const combinedMovements = useMemo(() => {
    const allMovements: CombinedMovement[] = [];
    const processedRemitoIds = new Set<string>();

    const filterFrom = dateFilter.from ? new Date(dateFilter.from + 'T00:00:00').getTime() : 0;
    const filterTo = dateFilter.to ? new Date(dateFilter.to + 'T23:59:59').getTime() : Infinity;

    gastos.forEach(g => {
      const d = new Date(g.fecha + 'T00:00:00').getTime();
      if (d >= filterFrom && d <= filterTo) {
        const assignedUser = g.vendedorId ? vendedoresMap.get(g.vendedorId)?.nombre : null;
        allMovements.push({
          id: g.id,
          fecha: g.fecha,
          type: 'gasto',
          concepto: `${g.concepto}${g.nroRecibo ? ` (Rec: ${g.nroRecibo})` : ''}${assignedUser ? ` - Asig: ${assignedUser}` : ''}`,
          pagos: g.pagos,
          total: g.pagos.reduce((sum, p) => sum + p.monto, 0),
          original: g,
        });
      }
    });

    const filteredPagos = registrosPago.filter(p => {
      const d = new Date(p.fecha + 'T00:00:00').getTime();
      return d >= filterFrom && d <= filterTo;
    });

    const otherPayments = filteredPagos.filter(p => p.origen.tipo !== 'factura');
    const invoicePayments = filteredPagos.filter(p => p.origen.tipo === 'factura');
    const pagosAgrupados = otherPayments.reduce((acc: Record<string, RegistroPago[]>, p) => {
      const k = p.origen.id;
      if (!acc[k]) acc[k] = [];
      acc[k].push(p);
      return acc;
    }, {});

    Object.values(pagosAgrupados).forEach((grupo: RegistroPago[]) => {
      const p1 = grupo[0];
      let concepto = '';
      let ventaId: string | undefined;

      if (p1.origen.tipo === 'remito') {
        processedRemitoIds.add(p1.origen.id);
        const r = remitosMap.get(p1.origen.id);
        const vendorObj = r?.vendedorId ? vendedoresMap.get(r.vendedorId) : null;
        const vendorName = vendorObj?.nombre || 'N/A';
        const clientName = r?.clienteId
          ? (clientesMap.get(r.clienteId)?.nombre || 'N/A')
          : (r?.esVentaMostrador ? `${vendorName} - Venta Mostrador` : (vendorName || 'Venta Stock'));
        concepto = r?.clienteId ? `${clientName} (#${r?.puntoVenta}-${r?.numero})` : `${clientName}`;
        ventaId = p1.origen.id;
      } else if (p1.origen.tipo === 'venta_vendedor') {
        const v = ventasVendedorMap.get(p1.origen.id);
        const actorName = v?.clienteId ? (clientesMap.get(v.clienteId)?.nombre || 'N/A') : (vendedoresMap.get(p1.vendedorId!)?.nombre || 'Local');
        concepto = `${actorName} (Venta Stock Histórica)`;
        ventaId = p1.origen.id;
      } else {
        const nombreActor = clientesMap.get(p1.clienteId!)?.nombre || vendedoresMap.get(p1.vendedorId!)?.nombre || 'N/A';
        concepto = `${nombreActor} - ${p1.concepto || 'Ingreso Manual'}`;
      }

      allMovements.push({
        id: p1.origen.id,
        fecha: p1.fecha,
        type: 'ingreso',
        concepto,
        pagos: grupo.map(p => ({ metodo: p.metodo, monto: p.monto })),
        total: grupo.reduce((sum, p) => sum + p.monto, 0),
        original: grupo,
        ventaId,
      });
    });

    invoicePayments.forEach(p => {
      const clientName = clientesMap.get(p.clienteId!)?.nombre || 'N/A';
      const invoiceNum = facturasMap.get(p.origen.id)?.numero || 'N/A';
      allMovements.push({
        id: p.id,
        fecha: p.fecha,
        type: 'ingreso',
        concepto: `${clientName} (Cobro Fact ${invoiceNum})`,
        pagos: [{ metodo: p.metodo, monto: p.monto }],
        total: p.monto,
        original: [p],
      });
    });

    remitos.forEach(r => {
      const d = new Date(r.fecha + 'T00:00:00').getTime();
      if (d >= filterFrom && d <= filterTo && !processedRemitoIds.has(r.id) && !r.esAjuste) {
        const totalR = getRemitoTotal(r);
        if (totalR > 0) {
          const vendorObj = r.vendedorId ? vendedoresMap.get(r.vendedorId) : null;
          const vendorName = vendorObj?.nombre || 'N/A';
          const clientName = r.clienteId
            ? (clientesMap.get(r.clienteId)?.nombre || 'N/A')
            : (r.esVentaMostrador ? `${vendorName} - Venta Mostrador` : (vendorName || 'Venta Stock'));
          allMovements.push({
            id: r.id,
            fecha: r.fecha,
            type: 'ingreso',
            concepto: r.clienteId ? `${clientName} (#${r.puntoVenta}-${r.numero} Cta. Cte.)` : `${clientName} (Cta. Cte.)`,
            pagos: [{ metodo: MetodoPago.CTA_CTE, monto: totalR }],
            total: totalR,
            original: r,
            ventaId: r.id,
            isCtaCtePura: true,
          });
        }
      }
    });

    extraMovementsFromPlugins.forEach(m => {
      const d = new Date(m.fecha + 'T00:00:00').getTime();
      if (d >= filterFrom && d <= filterTo) {
        allMovements.push(m);
      }
    });

    return allMovements
      .filter(m => !hideCtaCte || !m.isCtaCtePura)
      .sort((a, b) => new Date(b.fecha + 'T00:00:00').getTime() - new Date(a.fecha + 'T00:00:00').getTime() || b.id.localeCompare(a.id));
  }, [gastos, registrosPago, extraMovementsFromPlugins, remitos, remitosMap, ventasVendedorMap, clientesMap, vendedoresMap, facturasMap, dateFilter, getRemitoTotal, hideCtaCte]);

  const displayedMovements = useMemo(() => combinedMovements.slice(0, itemsLimit), [combinedMovements, itemsLimit]);

  const renderBalanceSection = (data: Record<string, number>, title: string, isDaily: boolean) => (
    <section className={styles.balanceSection}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      <div className={styles.kpiGrid}>
        {Object.entries(data).map(([m, val]) => {
          if (m !== 'total' && val === 0) return null;
          const isTotal = m === 'total';
          return (
            <div key={m} className={`${dv.kpiCard} ${styles.kpiCardCompact} ${isTotal ? styles.kpiTotal : ''}`}>
              <p className={`${dv.kpiLabel} ${isTotal ? styles.kpiTotalLabel : ''}`}>
                {isTotal ? (isDaily ? 'Caja del día' : 'Saldo total') : m}
              </p>
              <p className={`${dv.kpiValue} ${styles.kpiValueFit} ${isTotal ? styles.kpiTotalValue : ''}`}>
                {formatCurrency(val)}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );

  return (
    <div className={dv.container}>
      <div className={dv.headerRow}>
        <div>
          <h1 className={dv.title}>Caja &amp; Administración</h1>
          <p className={dv.subtitle}>Arqueo diario, saldo acumulado y movimientos</p>
        </div>
        <Button variant="primary" onClick={() => openActionModal('VENTA')}>
          <Plus size={16} /> Nuevo movimiento <span className={dv.shortcut}>(Alt+N)</span>
        </Button>
      </div>

      {renderBalanceSection(dailyBalances, `Arqueo del día (${new Date().toLocaleDateString('es-AR')})`, true)}
      {renderBalanceSection(totalBalances, 'Acumulado histórico', false)}

      <div className={styles.filterBar}>
        <label className={styles.switchWrap}>
          <button
            type="button"
            role="switch"
            aria-checked={!hideCtaCte}
            onClick={() => setHideCtaCte(!hideCtaCte)}
            className={`${styles.switch} ${!hideCtaCte ? styles.switchActive : ''}`}
          >
            <span className={styles.switchKnob} />
          </button>
          <div>
            <div className={dv.primaryCell} style={{ fontSize: 'var(--text-xs)' }}>Ventas crédito</div>
            <div className={dv.mutedCell}>{hideCtaCte ? 'Ocultas' : 'Visibles'}</div>
          </div>
        </label>

        <div className={styles.dateFilters}>
          <div className={styles.dateField}>
            <Input type="date" label="Desde" value={dateFilter.from} onChange={e => setDateFilter({ ...dateFilter, from: e.target.value })} />
          </div>
          <div className={styles.dateField}>
            <Input type="date" label="Hasta" value={dateFilter.to} onChange={e => setDateFilter({ ...dateFilter, to: e.target.value })} />
          </div>
          <Button variant="secondary" onClick={() => setDateFilter({ from: '', to: '' })}>
            Limpiar
          </Button>
        </div>
      </div>

      <Card>
        <div className={dv.tableWrap}>
          <table className={dv.table}>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Referencia</th>
                <th className={dv.right}>Monto</th>
                <th className={dv.right}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {displayedMovements.map(mov => {
                const isExpanded = expandedRowId === mov.id;
                const isEditDisabled = mov.type === 'ingreso' && Array.isArray(mov.original) && mov.original[0].origen.tipo === 'factura';
                const linkedVenta = mov.ventaId ? ventasVendedorMap.get(mov.ventaId) : null;
                const isPureCredit = mov.isCtaCtePura;

                return (
                  <React.Fragment key={mov.id}>
                    <tr className={styles.clickableRow} onClick={() => setExpandedRowId(isExpanded ? null : mov.id)}>
                      <td className={dv.mono}>{new Date(mov.fecha + 'T00:00:00').toLocaleDateString('es-AR')}</td>
                      <td>
                        <div className={dv.primaryCell}>{mov.concepto}</div>
                        {linkedVenta && <span className={`${dv.badge} ${dv.badgeInfo}`} style={{ marginTop: 4 }}>Venta directa de stock</span>}
                      </td>
                      <td className={`${dv.num} ${isPureCredit ? dv.mutedCell : mov.type === 'ingreso' ? dv.numSuccess : dv.numDanger}`}>
                        {isPureCredit ? `(Crédito) ${formatCurrency(mov.total)}` : `${mov.type === 'ingreso' ? '+' : '-'}${formatCurrency(mov.total)}`}
                      </td>
                      <td className={dv.right}>
                        <div className={dv.actionGroup}>
                          {!isEditDisabled && (
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label="Editar movimiento"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (mov.type === 'gasto') {
                                  setIsLegacyModalOpen(true);
                                } else if (mov.ventaId && remitosMap.has(mov.ventaId)) {
                                  setRemitoModalData(remitosMap.get(mov.ventaId));
                                  setIsRemitoModalOpen(true);
                                } else if (isPureCredit) {
                                  if (remitosMap.has(mov.id)) {
                                    setRemitoModalData(remitosMap.get(mov.id));
                                    setIsRemitoModalOpen(true);
                                  } else {
                                    setIsLegacyModalOpen(true);
                                  }
                                } else {
                                  const original = mov.original as RegistroPago[];
                                  const p1 = original[0];
                                  if (p1.origen.tipo === 'remito') {
                                    setRemitoModalData(remitosMap.get(p1.origen.id));
                                    setIsRemitoModalOpen(true);
                                  } else {
                                    setIsLegacyModalOpen(true);
                                  }
                                }
                              }}
                            >
                              <Pencil size={15} />
                            </Button>
                          )}
                          <ChevronDown
                            size={16}
                            style={{
                              color: 'var(--color-text-muted)',
                              transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                              transition: 'transform 150ms ease',
                            }}
                          />
                        </div>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className={styles.expandedRow}>
                        <td colSpan={4}>
                          <div className={dv.grid2}>
                            <div className={styles.detailStack}>
                              <p className={dv.kpiLabel} style={{ margin: 0 }}>Detalle de medios</p>
                              {mov.pagos.map((p, idx) => (
                                <div key={idx} className={styles.detailBox}>
                                  <span>{p.metodo}</span>
                                  <strong style={{ color: p.metodo === MetodoPago.CTA_CTE ? 'var(--color-text-muted)' : 'var(--color-success)' }}>
                                    {formatCurrency(p.monto)}
                                  </strong>
                                </div>
                              ))}
                            </div>

                            {(linkedVenta || isPureCredit) && (
                              <div className={styles.detailStack}>
                                <p className={dv.kpiLabel} style={{ margin: 0 }}>Productos entregados</p>
                                {(linkedVenta || (mov.original as any)).movimientos.map((m: any, idx: number) => {
                                  const p = productosMap.get(m.productoId);
                                  const cant = m.entregados !== undefined ? m.entregados : m.cantidad;
                                  return (
                                    <div key={idx} className={styles.detailBox}>
                                      <span>{p?.nombre} × {cant}</span>
                                      <span className={dv.mono}>{formatCurrency(m.precioUnitario || p?.precio || 0)} c/u</span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {(mov.original as any).observaciones && (
                            <div className={styles.detailBox} style={{ marginTop: 'var(--space-3)', display: 'block' }}>
                              <p className={dv.kpiLabel}>Observaciones</p>
                              <MarkdownPreview value={(mov.original as any).observaciones} />
                            </div>
                          )}

                          {!isEditDisabled && (
                            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-3)' }}>
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMovimientoParaBorrar(mov);
                                }}
                              >
                                <Trash2 size={14} /> Eliminar registro
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}

              {displayedMovements.length === 0 && (
                <tr>
                  <td colSpan={4} className={dv.empty}>No hay movimientos para los filtros seleccionados.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {displayedMovements.length < combinedMovements.length && (
          <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 'var(--space-3)' }}>
            <Button variant="ghost" size="sm" onClick={() => setItemsLimit(prev => prev + 50)}>
              Cargar más movimientos...
            </Button>
          </div>
        )}
      </Card>

      {isActionModalOpen && (
        <Modal isOpen={isActionModalOpen} onClose={() => setIsActionModalOpen(false)}>
          <CajaUnifiedForm
            initialType={actionInitialType === 'GASTO' ? 'GASTO' : 'VENTA'}
            productos={productos}
            clientes={clientes}
            vendedores={vendedores}
            currentUser={currentUser || vendedores[0]}
            remitos={remitos}
            registrosPago={registrosPago}
            causasRecambio={[]}
            onSaveRemito={handleSaveRemito}
            onSaveGasto={addGasto}
            onAddCliente={handleAddQuickClient}
            onClose={() => setIsActionModalOpen(false)}
          />
        </Modal>
      )}

      {isLegacyModalOpen && (
        <Modal isOpen={isLegacyModalOpen} onClose={() => setIsLegacyModalOpen(false)}>
          <p className={dv.mutedCell}>Modo edición avanzada (registros históricos).</p>
        </Modal>
      )}

      {isRemitoModalOpen && (
        <Modal isOpen={isRemitoModalOpen} onClose={() => setIsRemitoModalOpen(false)}>
          <RemitoForm
            remito={remitoModalData}
            clientes={clientes}
            vendedores={vendedores}
            productos={productos}
            currentUser={vendedores[0]}
            onSave={handleSaveRemito}
            onAddCliente={handleAddQuickClient}
            onClose={() => setIsRemitoModalOpen(false)}
            remitos={remitos}
            registrosPago={registrosPago}
            causasRecambio={[]}
          />
        </Modal>
      )}

      {movimientoParaBorrar && (
        <Modal isOpen={!!movimientoParaBorrar} onClose={() => setMovimientoParaBorrar(null)}>
          <div className={styles.deleteDialog}>
            <div className={styles.deleteIcon}>
              <Trash2 size={24} />
            </div>
            <h2 className={dv.title}>¿Borrar de Caja?</h2>
            {(!Array.isArray(movimientoParaBorrar.original) && 'proveedorId' in movimientoParaBorrar.original) ? (
              <>
                <p className={dv.subtitle}>
                  Esto es un pago a proveedor. Para eliminarlo, dirigite a la sección de Proveedores.
                </p>
                <Button variant="secondary" onClick={() => setMovimientoParaBorrar(null)}>Entendido</Button>
              </>
            ) : (
              <>
                <p className={dv.subtitle}>Esta acción es irreversible.</p>
                <div className={dv.actionGroup}>
                  <Button variant="secondary" onClick={() => setMovimientoParaBorrar(null)}>Cancelar</Button>
                  <Button
                    variant="danger"
                    onClick={() => {
                      if (movimientoParaBorrar.type === 'gasto') deleteGasto(movimientoParaBorrar.id);
                      else if (movimientoParaBorrar.isCtaCtePura) deleteGasto(movimientoParaBorrar.id);
                      else (movimientoParaBorrar.original as RegistroPago[]).forEach(p => deleteRegistroPago(p.id));
                      setMovimientoParaBorrar(null);
                      showNotification('Registro borrado.', 'success');
                    }}
                  >
                    Sí, eliminar
                  </Button>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
};

export default CajaView;
