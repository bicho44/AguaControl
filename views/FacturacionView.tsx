import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  Cliente,
  Remito,
  Factura,
  Producto,
  RegistroPago,
  EstadoFactura,
  MetodoPago,
  PagoDetalle,
  Contrato,
  Servicio,
} from '../types';
import Modal from '../components/Modal';
import { Button, Card, Input, Select } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';
import styles from './FacturacionView.module.css';
import { formatCurrency } from '../src/shared/utils';
import { useNotification } from '../context/NotificationContext';
import { getLocalDateString } from '../utils/dateUtils';
import LiquidacionAbonosView from './LiquidacionAbonosView';
import { getFormatNro } from './FacturasListView';

interface FacturacionViewProps {
  clientes: Cliente[];
  remitos: Remito[];
  facturas: Factura[];
  productos: Producto[];
  contratos: Contrato[];
  servicios: Servicio[];
  registrosPago: RegistroPago[];
  addFactura: (factura: Omit<Factura, 'id' | 'pagoIds' | 'estado' | 'numero'>) => void;
  addPagoToFactura: (facturaId: string, fecha: string, pagos: PagoDetalle[]) => void;
}

interface PagoFacturaFormProps {
  factura: Factura;
  montoRestante: number;
  onSave: (facturaId: string, fecha: string, pagos: PagoDetalle[]) => void;
  onClose: () => void;
}

const PagoFacturaForm: React.FC<PagoFacturaFormProps> = ({ factura, montoRestante, onSave, onClose }) => {
  const montoInicial = Math.round(montoRestante * 100) / 100;
  const [pagos, setPagos] = useState<PagoDetalle[]>([{ monto: montoInicial, metodo: MetodoPago.EFECTIVO }]);
  const [fecha, setFecha] = useState(getLocalDateString());

  const handlePagoChange = (index: number, field: keyof PagoDetalle, value: string | MetodoPago) => {
    const newPagos = [...pagos];
    const updatedValue = field === 'monto' ? (value === '' ? 0 : Number(value)) : value;
    newPagos[index] = { ...newPagos[index], [field]: updatedValue };
    setPagos(newPagos);
  };

  const addPago = useCallback(() => setPagos(prev => [...prev, { monto: 0, metodo: MetodoPago.EFECTIVO }]), []);
  const removePago = (index: number) => setPagos(pagos.filter((_, i) => i !== index));

  const handleSubmit = useCallback((e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const pagosValidos = pagos.filter(p => p.monto > 0);
    if (pagosValidos.length > 0) onSave(factura.id, fecha, pagosValidos);
  }, [pagos, factura.id, fecha, onSave]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      } else if (e.altKey && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        addPago();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSubmit, addPago]);

  return (
    <form onSubmit={handleSubmit} className={dv.form}>
      <div>
        <h2 className={dv.title}>Cobro de factura {getFormatNro(factura)}</h2>
        <p className={dv.subtitle}>
          Saldo restante:{' '}
          <strong style={{ color: 'var(--color-danger)' }}>{formatCurrency(montoRestante)}</strong>
        </p>
      </div>

      <Input label="Fecha de pago" type="date" value={fecha} onChange={e => setFecha(e.target.value)} required />

      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>Medios de pago</legend>
        {pagos.map((pago, index) => (
          <div key={index} className={styles.pagoRow}>
            <Input
              type="number"
              label="Monto"
              value={pago.monto}
              onChange={e => handlePagoChange(index, 'monto', e.target.value)}
              placeholder="Monto"
              step="0.01"
              required
            />
            <Select
              label="Medio"
              value={pago.metodo}
              onChange={e => handlePagoChange(index, 'metodo', e.target.value as MetodoPago)}
              options={Object.values(MetodoPago).map(m => ({ value: m, label: m }))}
            />
            <Button variant="danger" size="sm" onClick={() => removePago(index)} aria-label="Eliminar medio">
              <Trash2 size={14} />
            </Button>
          </div>
        ))}
        <Button variant="secondary" size="sm" onClick={addPago}>
          <Plus size={14} /> Otro medio <span className={dv.shortcut}>(Alt+P)</span>
        </Button>
      </fieldset>

      <div className={dv.formFooter}>
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button variant="primary" type="submit">
          Registrar cobro <span className={dv.shortcut}>(Ctrl+Enter)</span>
        </Button>
      </div>
    </form>
  );
};

const FacturacionView: React.FC<FacturacionViewProps> = ({
  clientes,
  remitos,
  facturas,
  productos,
  contratos,
  servicios,
  registrosPago,
  addFactura,
  addPagoToFactura,
}) => {
  const [activeTab, setActiveTab] = useState<'cuentacorriente' | 'liquidacion'>('cuentacorriente');
  const [puntoVenta, setPuntoVenta] = useState<number | ''>('');
  const [numeroComprobante, setNumeroComprobante] = useState<number | ''>('');
  const [selectedClienteId, setSelectedClienteId] = useState<string>('');
  const [selectedRemitos, setSelectedRemitos] = useState<Set<string>>(new Set());
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [facturaObservations, setFacturaObservations] = useState('');
  const [initialAbonoSearch, setInitialAbonoSearch] = useState('');
  const [pagandoFacturaInfo, setPagandoFacturaInfo] = useState<{ factura: Factura; montoRestante: number } | null>(null);
  const [clientSearchTerm, setClientSearchTerm] = useState('');
  const [sortOrder, setSortOrder] = useState<'nombre' | 'deuda'>('nombre');
  const { showNotification } = useNotification();

  const productosMap = useMemo(() => new Map(productos.map(p => [p.id, p])), [productos]);
  const clientesMap = useMemo(() => new Map(clientes.map(c => [c.id, c])), [clientes]);

  const filteredClientesList = useMemo(() => {
    const clientesCtaCte = clientes.filter(c => c.tieneCuentaCorriente);
    return clientesCtaCte
      .map(cliente => {
        const facturasCliente = facturas.filter(
          f => f.clienteId === cliente.id && f.estado !== EstadoFactura.PAGADO && f.estado !== EstadoFactura.ANULADO
        );
        const deudaTotal = facturasCliente.reduce((sum, f) => {
          const pagado = (f.pagoIds || []).reduce((ps, id) => ps + (registrosPago.find(p => p.id === id)?.monto || 0), 0);
          return sum + (f.monto - pagado);
        }, 0);
        return { cliente, deudaTotal, facturasPendientes: facturasCliente.length };
      })
      .filter(c => !clientSearchTerm || c.cliente.nombre.toLowerCase().includes(clientSearchTerm.toLowerCase()))
      .sort((a, b) => sortOrder === 'deuda' ? b.deudaTotal - a.deudaTotal : a.cliente.nombre.localeCompare(b.cliente.nombre));
  }, [clientes, facturas, registrosPago, clientSearchTerm, sortOrder]);

  const getRemitoTotal = useCallback((remito: Remito) => {
    if (remito.esAjuste) return 0;
    const cliente = clientesMap.get(remito.clienteId);
    const preciosEspecialesMap = new Map(cliente?.preciosEspeciales?.map(p => [p.productoId, p.precio]));
    return remito.movimientos.reduce((sum, mov) => {
      const prod = productosMap.get(mov.productoId);
      if (!prod) return sum;
      const precio = mov.precioUnitario ?? preciosEspecialesMap.get(mov.productoId) ?? prod.precio;
      return sum + mov.entregados * precio;
    }, 0);
  }, [productosMap, clientesMap]);

  const clienteData = useMemo(() => {
    if (!selectedClienteId) return null;

    const rems = remitos
      .filter(r => {
        if (r.clienteId !== selectedClienteId || r.facturaId || r.esAjuste) return false;
        if (startDate && r.fecha < startDate) return false;
        if (endDate && r.fecha > endDate) return false;
        return true;
      })
      .sort((a, b) => new Date(b.fecha + 'T00:00:00').getTime() - new Date(a.fecha + 'T00:00:00').getTime());

    const facts = facturas
      .filter(f => f.clienteId === selectedClienteId)
      .sort((a, b) => new Date(b.fecha + 'T00:00:00').getTime() - new Date(a.fecha + 'T00:00:00').getTime());

    const totalDeuda = facts
      .filter(f => f.estado !== EstadoFactura.PAGADO && f.estado !== EstadoFactura.ANULADO)
      .reduce((sum, f) => {
        const pagado = (f.pagoIds || []).reduce((ps, id) => ps + (registrosPago.find(p => p.id === id)?.monto || 0), 0);
        return sum + (f.monto - pagado);
      }, 0);

    const tieneAbonos = contratos.some(
      c => c.clienteId === selectedClienteId && c.estado === 'Activo' && c.tipo === 'Abono Fijo'
    );

    return { remitosPendientes: rems, facturasCliente: facts, totalDeuda, tieneAbonos };
  }, [selectedClienteId, remitos, facturas, registrosPago, startDate, endDate, contratos]);

  const maxFacturas = useMemo(() => {
    const lastPv = facturas.length > 0 ? facturas[facturas.length - 1].puntoVenta || 1 : 1;
    const fncs = facturas.filter(f => f.puntoVenta === lastPv).map(f => f.numeroComprobante || 0);
    return { pv: lastPv, nc: fncs.length > 0 ? Math.max(...fncs) + 1 : 1 };
  }, [facturas]);

  useEffect(() => {
    if (puntoVenta === '' && numeroComprobante === '') {
      setPuntoVenta(maxFacturas.pv);
      setNumeroComprobante(maxFacturas.nc);
    }
  }, [maxFacturas, puntoVenta, numeroComprobante]);

  const handleGenerarFactura = () => {
    if (selectedRemitos.size === 0) return;
    if (puntoVenta === '' || numeroComprobante === '') {
      showNotification('Debe ingresar Punto de Venta y Número de Comprobante.', 'error');
      return;
    }

    const rems = clienteData?.remitosPendientes.filter(r => selectedRemitos.has(r.id)) || [];
    const mt = rems.reduce((sum, r) => sum + getRemitoTotal(r), 0);
    addFactura({
      fecha: getLocalDateString(),
      clienteId: selectedClienteId,
      remitosIds: Array.from(selectedRemitos),
      monto: mt,
      observaciones: facturaObservations,
      puntoVenta: Number(puntoVenta),
      numeroComprobante: Number(numeroComprobante),
    });
    setSelectedRemitos(new Set());
    setFacturaObservations('');
    setPuntoVenta(Number(puntoVenta));
    setNumeroComprobante(Number(numeroComprobante) + 1);
    showNotification('Factura generada.', 'success');
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (activeTab !== 'cuentacorriente') return;
      if (document.activeElement?.tagName === 'INPUT') return;

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const currentIndex = filteredClientesList.findIndex(c => c.cliente.id === selectedClienteId);
        const nextIndex = e.key === 'ArrowDown'
          ? (currentIndex < filteredClientesList.length - 1 ? currentIndex + 1 : 0)
          : (currentIndex > 0 ? currentIndex - 1 : filteredClientesList.length - 1);

        if (nextIndex !== -1 && filteredClientesList[nextIndex]) {
          setSelectedClienteId(filteredClientesList[nextIndex].cliente.id);
          setSelectedRemitos(new Set());
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab, filteredClientesList, selectedClienteId]);

  const totalSeleccionado = clienteData
    ? clienteData.remitosPendientes.filter(r => selectedRemitos.has(r.id)).reduce((s, r) => s + getRemitoTotal(r), 0)
    : 0;

  return (
    <div className={dv.container}>
      <div className={dv.headerRow}>
        <div>
          <h1 className={dv.title}>Facturación</h1>
          <p className={dv.subtitle}>Cuentas corrientes y liquidación mensual de abonos</p>
        </div>

        <div className={dv.segmented} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cuentacorriente'}
            onClick={() => setActiveTab('cuentacorriente')}
            className={`${dv.segButton} ${activeTab === 'cuentacorriente' ? dv.segButtonActive : ''}`}
          >
            Cuentas corrientes
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'liquidacion'}
            onClick={() => setActiveTab('liquidacion')}
            className={`${dv.segButton} ${activeTab === 'liquidacion' ? dv.segButtonActive : ''}`}
          >
            Liquidación abonos
          </button>
        </div>
      </div>

      {activeTab === 'cuentacorriente' ? (
        <div className={styles.splitGrid}>
          <Card>
            <div className={styles.clientListHeader}>
              <Input
                placeholder="Buscar cliente..."
                value={clientSearchTerm}
                onChange={(e) => setClientSearchTerm(e.target.value)}
              />
              <div className={styles.sortRow}>
                <Button
                  size="sm"
                  variant={sortOrder === 'nombre' ? 'primary' : 'secondary'}
                  onClick={() => setSortOrder('nombre')}
                >
                  A-Z
                </Button>
                <Button
                  size="sm"
                  variant={sortOrder === 'deuda' ? 'primary' : 'secondary'}
                  onClick={() => setSortOrder('deuda')}
                >
                  Mayor deuda
                </Button>
              </div>
            </div>

            <div className={styles.clientList}>
              {filteredClientesList.map(({ cliente, deudaTotal, facturasPendientes }) => (
                <button
                  key={cliente.id}
                  type="button"
                  onClick={() => {
                    setSelectedClienteId(cliente.id);
                    setSelectedRemitos(new Set());
                  }}
                  className={`${styles.clientItem} ${selectedClienteId === cliente.id ? styles.clientItemActive : ''}`}
                >
                  <p className={styles.clientName}>{cliente.nombre}</p>
                  <div className={styles.clientMeta}>
                    <span>{facturasPendientes} fac. pend.</span>
                    <span style={{ fontWeight: 700, color: deudaTotal > 0 ? 'var(--color-danger)' : 'var(--color-success)' }}>
                      {formatCurrency(deudaTotal)}
                    </span>
                  </div>
                </button>
              ))}
              {filteredClientesList.length === 0 && (
                <div className={dv.empty}>No hay clientes con cuenta corriente.</div>
              )}
            </div>
          </Card>

          <div>
            {clienteData ? (
              <div className={dv.container}>
                <div className={dv.grid2}>
                  <Card title="Resumen">
                    <div className={styles.debtRow}>
                      <span className={dv.kpiLabel} style={{ margin: 0 }}>Deuda facturada</span>
                      <span className={styles.debtAmount}>{formatCurrency(clienteData.totalDeuda)}</span>
                    </div>

                    {clienteData.tieneAbonos && (
                      <div className={styles.abonoBanner}>
                        <div className={styles.abonoHeader}>
                          <span className={`${dv.badge} ${dv.badgeInfo}`}>Cliente con abono activo</span>
                          <Button
                            size="sm"
                            onClick={() => {
                              const cliente = clientesMap.get(selectedClienteId);
                              setInitialAbonoSearch(cliente?.nombre || '');
                              setActiveTab('liquidacion');
                            }}
                          >
                            Ir a liquidar
                          </Button>
                        </div>
                        <p className={dv.mutedCell} style={{ margin: 0 }}>
                          Se recomienda usar la pestaña &ldquo;Liquidación abonos&rdquo; para este cliente.
                        </p>
                      </div>
                    )}
                  </Card>

                  <Card title="Emitir comprobante">
                    <div className={dv.form}>
                      <div className={dv.grid2}>
                        <Input
                          label="Pto. venta *"
                          type="number"
                          value={puntoVenta === '' ? '' : puntoVenta}
                          onChange={e => setPuntoVenta(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                        />
                        <Input
                          label="Nro. comprobante *"
                          type="number"
                          value={numeroComprobante === '' ? '' : numeroComprobante}
                          onChange={e => setNumeroComprobante(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                        />
                      </div>
                      <Input
                        placeholder="Observaciones de la factura..."
                        value={facturaObservations}
                        onChange={e => setFacturaObservations(e.target.value)}
                      />
                      <Button
                        fullWidth
                        onClick={handleGenerarFactura}
                        disabled={selectedRemitos.size === 0 || puntoVenta === '' || numeroComprobante === ''}
                      >
                        Generar factura ({formatCurrency(totalSeleccionado)})
                      </Button>
                    </div>
                  </Card>
                </div>

                <Card title="Remitos pendientes de facturación">
                  <div className={styles.dateFilterRow}>
                    <Input type="date" label="Desde" value={startDate} onChange={e => setStartDate(e.target.value)} />
                    <Input type="date" label="Hasta" value={endDate} onChange={e => setEndDate(e.target.value)} />
                    <Button variant="secondary" size="sm" onClick={() => { setStartDate(''); setEndDate(''); }}>
                      Limpiar
                    </Button>
                  </div>

                  <div className={dv.tableWrap}>
                    <table className={dv.table}>
                      <thead>
                        <tr>
                          <th className={dv.center} style={{ width: 44 }}>
                            <input
                              type="checkbox"
                              className={styles.checkbox}
                              checked={clienteData.remitosPendientes.length > 0 && selectedRemitos.size === clienteData.remitosPendientes.length}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedRemitos(new Set(clienteData.remitosPendientes.map(r => r.id)));
                                } else {
                                  setSelectedRemitos(new Set());
                                }
                              }}
                              aria-label="Seleccionar todos los remitos"
                            />
                          </th>
                          <th>Fecha</th>
                          <th>Número</th>
                          <th className={dv.right}>Monto</th>
                        </tr>
                      </thead>
                      <tbody>
                        {clienteData.remitosPendientes.map(r => (
                          <tr key={r.id}>
                            <td className={dv.center}>
                              <input
                                type="checkbox"
                                className={styles.checkbox}
                                checked={selectedRemitos.has(r.id)}
                                onChange={() => {
                                  const ns = new Set(selectedRemitos);
                                  if (ns.has(r.id)) ns.delete(r.id);
                                  else ns.add(r.id);
                                  setSelectedRemitos(ns);
                                }}
                                aria-label={`Seleccionar remito ${r.numero}`}
                              />
                            </td>
                            <td>{new Date(r.fecha + 'T00:00:00').toLocaleDateString('es-AR')}</td>
                            <td className={dv.mono}>
                              {r.puntoVenta.toString().padStart(4, '0')}-{r.numero.toString().padStart(8, '0')}
                            </td>
                            <td className={dv.num}>{formatCurrency(getRemitoTotal(r))}</td>
                          </tr>
                        ))}
                        {clienteData.remitosPendientes.length === 0 && (
                          <tr>
                            <td colSpan={4} className={dv.empty}>No hay remitos pendientes para este cliente.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </Card>

                <Card title="Facturas emitidas">
                  <div className={styles.invoiceList}>
                    {clienteData.facturasCliente.map(f => {
                      const pagado = (f.pagoIds || []).reduce((s, id) => s + (registrosPago.find(p => p.id === id)?.monto || 0), 0);
                      const saldo = f.monto - pagado;
                      return (
                        <div key={f.id} className={styles.detailItem}>
                          <div>
                            <p className={dv.primaryCell} style={{ margin: 0 }}>Factura {getFormatNro(f)}</p>
                            <p className={dv.mutedCell} style={{ margin: '2px 0 0' }}>
                              {new Date(f.fecha + 'T00:00:00').toLocaleDateString('es-AR')} · Saldo: {formatCurrency(saldo)}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            onClick={() => setPagandoFacturaInfo({ factura: f, montoRestante: saldo })}
                            disabled={f.estado === EstadoFactura.PAGADO}
                          >
                            Pagar
                          </Button>
                        </div>
                      );
                    })}
                    {clienteData.facturasCliente.length === 0 && (
                      <div className={dv.empty}>Sin facturas emitidas.</div>
                    )}
                  </div>
                </Card>
              </div>
            ) : (
              <div className={styles.emptyPane}>
                Seleccioná un cliente de la lista para ver su cuenta corriente.
              </div>
            )}
          </div>
        </div>
      ) : (
        <LiquidacionAbonosView
          clientes={clientes}
          remitos={remitos}
          facturas={facturas}
          productos={productos}
          contratos={contratos}
          servicios={servicios}
          addFactura={addFactura as any}
          initialSearchTerm={initialAbonoSearch}
        />
      )}

      {pagandoFacturaInfo && (
        <Modal isOpen={true} onClose={() => setPagandoFacturaInfo(null)}>
          <PagoFacturaForm
            factura={pagandoFacturaInfo.factura}
            montoRestante={pagandoFacturaInfo.montoRestante}
            onSave={(fid, fec, pgs) => {
              addPagoToFactura(fid, fec, pgs);
              setPagandoFacturaInfo(null);
              showNotification('Cobro registrado.', 'success');
            }}
            onClose={() => setPagandoFacturaInfo(null)}
          />
        </Modal>
      )}
    </div>
  );
};

export default FacturacionView;
