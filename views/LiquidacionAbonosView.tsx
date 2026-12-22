import React, { useState, useMemo } from 'react';
import { Info, X } from 'lucide-react';
import {
  Cliente,
  Remito,
  Factura,
  Producto,
  Contrato,
  Servicio,
  EstadoContrato,
  TipoServicio,
  EstadoFactura,
} from '../types';
import { Button, Card, Input, Select } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';
import styles from './FacturacionView.module.css';
import { formatCurrency } from '../src/shared/utils';
import { useNotification } from '../context/NotificationContext';
import { getLocalDateString } from '../utils/dateUtils';

interface LiquidacionAbonosViewProps {
  clientes: Cliente[];
  remitos: Remito[];
  facturas: Factura[];
  productos: Producto[];
  contratos: Contrato[];
  servicios: Servicio[];
  addFactura: (factura: any) => Promise<void>;
  initialSearchTerm?: string;
}

const MONTHS = [
  { value: '0', label: 'Enero' },
  { value: '1', label: 'Febrero' },
  { value: '2', label: 'Marzo' },
  { value: '3', label: 'Abril' },
  { value: '4', label: 'Mayo' },
  { value: '5', label: 'Junio' },
  { value: '6', label: 'Julio' },
  { value: '7', label: 'Agosto' },
  { value: '8', label: 'Septiembre' },
  { value: '9', label: 'Octubre' },
  { value: '10', label: 'Noviembre' },
  { value: '11', label: 'Diciembre' },
];

const LiquidacionAbonosView: React.FC<LiquidacionAbonosViewProps> = ({
  clientes,
  remitos,
  facturas,
  productos,
  contratos,
  addFactura,
  initialSearchTerm = '',
}) => {
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [searchTerm, setSearchTerm] = useState(initialSearchTerm);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [observations, setObservations] = useState<Record<string, string>>({});
  const [puntoVenta, setPuntoVenta] = useState<number | ''>('');
  const [numeroComprobante, setNumeroComprobante] = useState<number | ''>('');
  const { showNotification } = useNotification();

  const maxFacturas = useMemo(() => {
    const lastPv = facturas.length > 0 ? facturas[facturas.length - 1].puntoVenta || 1 : 1;
    const fncs = facturas.filter(f => f.puntoVenta === lastPv).map(f => f.numeroComprobante || 0);
    return { pv: lastPv, nc: fncs.length > 0 ? Math.max(...fncs) + 1 : 1 };
  }, [facturas]);

  React.useEffect(() => {
    if (puntoVenta === '' && numeroComprobante === '') {
      setPuntoVenta(maxFacturas.pv);
      setNumeroComprobante(maxFacturas.nc);
    }
  }, [maxFacturas, puntoVenta, numeroComprobante]);

  const productosMap = useMemo(() => new Map(productos.map(p => [p.id, p])), [productos]);

  const years = useMemo(() => {
    const currentYear = new Date().getFullYear();
    return Array.from({ length: 5 }, (_, i) => ({
      value: String(currentYear - i),
      label: String(currentYear - i),
    }));
  }, []);

  const liquidaciones = useMemo(() => {
    const startDate = new Date(selectedYear, selectedMonth, 1);
    const endDate = new Date(selectedYear, selectedMonth + 1, 0, 23, 59, 59);

    return clientes.map(cliente => {
      const contratosActivos = contratos.filter(c =>
        c.clienteId === cliente.id &&
        c.estado === EstadoContrato.ACTIVO &&
        new Date(c.fechaInicio) <= endDate
      );

      if (contratosActivos.length === 0) return null;

      const remitosMes = remitos.filter(r =>
        r.clienteId === cliente.id &&
        !r.esAjuste &&
        !r.facturaId &&
        new Date(r.fecha + 'T00:00:00') >= startDate &&
        new Date(r.fecha + 'T00:00:00') <= endDate
      );

      const conceptoBusqueda = `Liquidación Abonos ${MONTHS[selectedMonth].label} ${selectedYear}`;
      const abonoYaFacturado = facturas.some(f =>
        f.clienteId === cliente.id &&
        f.observaciones?.includes(conceptoBusqueda) &&
        f.estado !== EstadoFactura.ANULADO
      );

      if (remitosMes.length === 0 && abonoYaFacturado) return null;

      interface AbonoResumen {
        montoFijoTotal: number;
        consumoIncluidoTotal: number;
        cantidadServicios: number;
        productoId: string;
      }

      const resumenAbonos: Record<string, AbonoResumen> = {};
      contratosActivos.forEach(c => {
        if (c.tipo !== TipoServicio.ABONO_FIJO) return;
        const prodId = c.productoConsumoId || '';
        if (!resumenAbonos[prodId]) {
          resumenAbonos[prodId] = {
            montoFijoTotal: 0,
            consumoIncluidoTotal: 0,
            cantidadServicios: 0,
            productoId: prodId,
          };
        }
        resumenAbonos[prodId].montoFijoTotal += c.montoMensual || 0;
        resumenAbonos[prodId].consumoIncluidoTotal += c.consumoIncluido || 0;
        resumenAbonos[prodId].cantidadServicios += 1;
      });

      const detalles = Object.values(resumenAbonos).map((abono: AbonoResumen) => {
        const prod = productosMap.get(abono.productoId);
        const precioEspecial = cliente.preciosEspeciales?.find(p => p.productoId === abono.productoId)?.precio;
        const precioUnitario = precioEspecial ?? prod?.precio ?? 0;

        const consumoReal = remitosMes.reduce((sum, r) => {
          const mov = r.movimientos.find(m => m.productoId === abono.productoId);
          return sum + (mov?.entregados || 0);
        }, 0);

        const promedioPorServicio = consumoReal / abono.cantidadServicios;
        let montoAFacturar = 0;
        let concepto = '';
        let esSoloConsumo = false;

        const montoFijoEfectivo = abonoYaFacturado ? 0 : abono.montoFijoTotal;
        const consumoIncluidoEfectivo = abonoYaFacturado ? 0 : abono.consumoIncluidoTotal;

        if (promedioPorServicio > 10) {
          montoAFacturar = consumoReal * precioUnitario;
          concepto = `Liquidación por Consumo Excedente (>10 b/serv): ${consumoReal} x ${formatCurrency(precioUnitario)}`;
          esSoloConsumo = true;
        } else {
          const excedente = Math.max(0, consumoReal - consumoIncluidoEfectivo);
          montoAFacturar = montoFijoEfectivo + excedente * precioUnitario;
          concepto = abonoYaFacturado
            ? `Excedente de nuevos remitos (${excedente} b.)`
            : `Abono Mensual (${abono.cantidadServicios} serv.) + Excedente (${excedente} b.)`;
        }

        return {
          ...abono,
          productoNombre: prod?.nombre || 'Producto Desconocido',
          consumoReal,
          precioUnitario,
          montoAFacturar,
          concepto,
          esSoloConsumo,
          promedioPorServicio,
        };
      });

      const totalAFacturar = detalles.reduce((sum, d) => sum + d.montoAFacturar, 0);

      return {
        cliente,
        detalles,
        totalAFacturar,
        remitosIds: remitosMes.map(r => r.id),
        yaFacturado: false,
      };
    }).filter(l => l !== null && l.totalAFacturar > 0) as any[];
  }, [clientes, remitos, facturas, productosMap, contratos, selectedMonth, selectedYear]);

  const filteredLiquidaciones = useMemo(() => {
    if (!searchTerm) return liquidaciones;
    return liquidaciones.filter(l => l.cliente.nombre.toLowerCase().includes(searchTerm.toLowerCase()));
  }, [liquidaciones, searchTerm]);

  const handleToggleSelect = (id: string) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const pendingToInvoice = useMemo(() => filteredLiquidaciones.filter(l => !l.yaFacturado), [filteredLiquidaciones]);

  const allFilteredSelected = useMemo(
    () => pendingToInvoice.length > 0 && pendingToInvoice.every(l => selectedIds.includes(l.cliente.id)),
    [pendingToInvoice, selectedIds]
  );

  const handleSelectAll = () => {
    const filteredIds = pendingToInvoice.map(l => l.cliente.id);
    if (allFilteredSelected) {
      setSelectedIds(prev => prev.filter(id => !filteredIds.includes(id)));
    } else {
      setSelectedIds(prev => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const handleFacturar = async (liq: any) => {
    if (puntoVenta === '' || numeroComprobante === '') {
      showNotification('Debe establecer Punto Venta y Nro Comprobante inicial en las opciones.', 'error');
      return;
    }
    try {
      await addFactura({
        clienteId: liq.cliente.id,
        fecha: getLocalDateString(),
        monto: liq.totalAFacturar,
        remitosIds: liq.remitosIds,
        puntoVenta: Number(puntoVenta),
        numeroComprobante: Number(numeroComprobante),
        concepto: `Liquidación Abonos ${MONTHS[selectedMonth].label} ${selectedYear}`,
        observaciones: observations[liq.cliente.id] || '',
      });
      showNotification(`Factura generada para ${liq.cliente.nombre}`, 'success');
      setNumeroComprobante(prev => prev === '' ? '' : Number(prev) + 1);
      setSelectedIds(prev => prev.filter(id => id !== liq.cliente.id));
      setObservations(prev => {
        const next = { ...prev };
        delete next[liq.cliente.id];
        return next;
      });
    } catch {
      showNotification('Error al generar factura', 'error');
    }
  };

  const handleFacturarSeleccionados = async () => {
    if (puntoVenta === '' || numeroComprobante === '') {
      showNotification('Debe establecer Punto Venta y Nro Comprobante inicial en las opciones.', 'error');
      return;
    }
    const toInvoice = filteredLiquidaciones.filter(l => selectedIds.includes(l.cliente.id) && !l.yaFacturado);
    if (toInvoice.length === 0) return;

    let successCount = 0;
    let nroCurrent = Number(numeroComprobante);
    for (const liq of toInvoice) {
      try {
        await addFactura({
          clienteId: liq.cliente.id,
          fecha: getLocalDateString(),
          monto: liq.totalAFacturar,
          remitosIds: liq.remitosIds,
          puntoVenta: Number(puntoVenta),
          numeroComprobante: nroCurrent,
          concepto: `Liquidación Abonos ${MONTHS[selectedMonth].label} ${selectedYear}`,
          observaciones: observations[liq.cliente.id] || '',
        });
        nroCurrent++;
        successCount++;
      } catch (e) {
        console.error(`Error facturando a ${liq.cliente.nombre}:`, e);
      }
    }

    if (successCount > 0) {
      showNotification(`${successCount} facturas generadas correctamente`, 'success');
      setNumeroComprobante(nroCurrent);
      setSelectedIds([]);
      setObservations({});
    } else {
      showNotification('Error al generar las facturas seleccionadas', 'error');
    }
  };

  return (
    <div className={dv.container}>
      <div className={dv.headerRow}>
        <div>
          <h2 className={dv.title}>Liquidación mensual de abonos</h2>
          <p className={dv.subtitle}>Cálculo automático de contratos activos y excedentes</p>
        </div>
        <div className={styles.periodSelectors}>
          <div className={styles.monthSelect}>
            <Select
              aria-label="Mes"
              value={String(selectedMonth)}
              onChange={e => setSelectedMonth(Number(e.target.value))}
              options={MONTHS}
            />
          </div>
          <div className={styles.yearSelect}>
            <Select
              aria-label="Año"
              value={String(selectedYear)}
              onChange={e => setSelectedYear(Number(e.target.value))}
              options={years}
            />
          </div>
        </div>
      </div>

      <Card>
        <div className={dv.toolbar} style={{ paddingBottom: 'var(--space-3)', borderBottom: '1px solid var(--color-border)' }}>
          <div className={dv.toolbarGroup} style={{ flex: 1 }}>
            <div className={dv.searchWrap}>
              <Input
                placeholder="Filtrar por nombre de cliente..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
              />
            </div>
            {searchTerm && (
              <Button variant="ghost" size="sm" onClick={() => setSearchTerm('')} aria-label="Limpiar filtro">
                <X size={14} />
              </Button>
            )}
          </div>
          {selectedIds.length > 0 && (
            <Button onClick={handleFacturarSeleccionados}>
              Facturar seleccionados ({selectedIds.length})
            </Button>
          )}
        </div>

        <div className={dv.tableWrap}>
          <table className={dv.table}>
            <thead>
              <tr>
                <th style={{ width: 40 }}>
                  <input
                    type="checkbox"
                    className={styles.checkbox}
                    checked={allFilteredSelected}
                    onChange={handleSelectAll}
                    aria-label="Seleccionar todos"
                  />
                </th>
                <th>Cliente</th>
                <th>Detalle abonos</th>
                <th className={dv.right}>Consumo</th>
                <th className={dv.right}>Total</th>
                <th>Observaciones</th>
                <th className={dv.center}>Acción</th>
              </tr>
            </thead>
            <tbody>
              {filteredLiquidaciones.map((liq, idx) => (
                <tr key={idx} className={selectedIds.includes(liq.cliente.id) ? styles.selectedRow : undefined}>
                  <td>
                    {!liq.yaFacturado && (
                      <input
                        type="checkbox"
                        className={styles.checkbox}
                        checked={selectedIds.includes(liq.cliente.id)}
                        onChange={() => handleToggleSelect(liq.cliente.id)}
                        aria-label={`Seleccionar ${liq.cliente.nombre}`}
                      />
                    )}
                  </td>
                  <td>
                    <div className={dv.primaryCell}>{liq.cliente.nombre}</div>
                    <div className={dv.mutedCell}>{liq.remitosIds.length} remito(s) en el mes</div>
                  </td>
                  <td>
                    {liq.detalles.map((d: any, i: number) => (
                      <div key={i} style={{ marginBottom: 4 }}>
                        <span style={{ fontSize: 'var(--text-xs)' }}>
                          {d.productoNombre}: {d.concepto}
                        </span>
                        {d.esSoloConsumo && (
                          <span className={`${dv.badge} ${dv.badgeWarning}`} style={{ marginLeft: 6 }}>
                            Exceso &gt;10 b/serv
                          </span>
                        )}
                      </div>
                    ))}
                  </td>
                  <td className={`${dv.num} ${dv.mono}`}>
                    {liq.detalles.reduce((s: number, d: any) => s + d.consumoReal, 0)} b.
                  </td>
                  <td className={dv.num}>{formatCurrency(liq.totalAFacturar)}</td>
                  <td>
                    <input
                      type="text"
                      placeholder="Nota..."
                      className={styles.noteInput}
                      value={observations[liq.cliente.id] || ''}
                      onChange={(e) => setObservations(prev => ({ ...prev, [liq.cliente.id]: e.target.value }))}
                    />
                  </td>
                  <td className={dv.center}>
                    {liq.yaFacturado ? (
                      <span className={`${dv.badge} ${dv.badgeSuccess}`}>Facturado</span>
                    ) : (
                      <Button size="sm" onClick={() => handleFacturar(liq)}>Facturar</Button>
                    )}
                  </td>
                </tr>
              ))}
              {filteredLiquidaciones.length === 0 && (
                <tr>
                  <td colSpan={7} className={dv.empty}>
                    No hay abonos pendientes de liquidar para este período.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <div className={`${dv.banner} ${dv.bannerInfo}`}>
        <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Mecánica de cálculo</strong>
          <p style={{ margin: '2px 0 0' }}>
            Se suman todos los contratos activos del cliente. Si el promedio por servicio supera 10 bidones, se anula el cargo fijo y se factura solo el consumo real. Si no, cargo fijo + excedentes.
          </p>
        </div>
      </div>
    </div>
  );
};

export default LiquidacionAbonosView;
