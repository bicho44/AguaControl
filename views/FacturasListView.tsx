import React, { useState, useMemo, useCallback } from 'react';
import { ChevronDown, Mail, Plus, Printer, Trash2 } from 'lucide-react';
import {
  Factura,
  Cliente,
  RegistroPago,
  EstadoFactura,
  PagoDetalle,
  MetodoPago,
  Remito,
  EmpresaSettings,
  Producto,
} from '../types';
import SearchableSelect from '../components/SearchableSelect';
import Modal from '../components/Modal';
import { Button, Card, Input, Select } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';
import styles from './FacturacionView.module.css';
import { formatCurrency } from '../src/shared/utils';
import { useNotification } from '../context/NotificationContext';
import { generateInvoicePDF } from '../utils/invoiceGenerator';
import { getLocalDateString } from '../utils/dateUtils';

export const getFormatNro = (f: Factura) => {
  if (f.puntoVenta !== undefined && f.numeroComprobante !== undefined) {
    return `${f.puntoVenta.toString().padStart(4, '0')}-${f.numeroComprobante.toString().padStart(8, '0')}`;
  }
  return f.numero || 'S/N';
};

interface FacturasListViewProps {
  facturas: Factura[];
  clientes: Cliente[];
  remitos: Remito[];
  productos: Producto[];
  registrosPago: RegistroPago[];
  addPagoToFactura: (facturaId: string, fecha: string, pagos: PagoDetalle[]) => void;
  empresaSettings: EmpresaSettings;
  markFacturaAsSent: (facturaId: string) => void;
}

const PagoFacturaForm: React.FC<{
  factura: Factura;
  montoRestante: number;
  onSave: (facturaId: string, fecha: string, pagos: PagoDetalle[]) => void;
  onClose: () => void;
}> = ({ factura, montoRestante, onSave, onClose }) => {
  const montoInicial = Math.round(montoRestante * 100) / 100;
  const [pagos, setPagos] = useState<PagoDetalle[]>([{ monto: montoInicial, metodo: MetodoPago.EFECTIVO }]);
  const [fecha, setFecha] = useState(getLocalDateString());

  const handlePagoChange = (index: number, field: keyof PagoDetalle, value: string | MetodoPago) => {
    const newPagos = [...pagos];
    const updatedValue = field === 'monto' ? (value === '' ? 0 : Number(value)) : value;
    newPagos[index] = { ...newPagos[index], [field]: updatedValue };
    setPagos(newPagos);
  };

  const addPago = () => setPagos([...pagos, { monto: 0, metodo: MetodoPago.EFECTIVO }]);
  const removePago = (index: number) => setPagos(pagos.filter((_, i) => i !== index));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pagosValidos = pagos.filter(p => p.monto > 0);
    if (pagosValidos.length > 0) {
      onSave(factura.id, fecha, pagosValidos);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={dv.form}>
      <div>
        <h2 className={dv.title}>Registrar pago — Factura {getFormatNro(factura)}</h2>
        <p className={dv.subtitle}>
          Total: <strong>{formatCurrency(factura.monto)}</strong> · Saldo restante:{' '}
          <strong>{formatCurrency(montoRestante)}</strong>
        </p>
      </div>

      <Input
        type="date"
        label="Fecha de pago"
        value={fecha}
        onChange={e => setFecha(e.target.value)}
        required
      />

      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>Detalle de pago</legend>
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
              label="Método de pago"
              value={pago.metodo}
              onChange={e => handlePagoChange(index, 'metodo', e.target.value as MetodoPago)}
              options={Object.values(MetodoPago).map(m => ({ value: m, label: m }))}
            />
            <Button type="button" variant="danger" size="sm" onClick={() => removePago(index)} aria-label="Eliminar pago">
              <Trash2 size={14} />
            </Button>
          </div>
        ))}
        <Button type="button" variant="secondary" size="sm" onClick={addPago}>
          <Plus size={14} /> Agregar forma de pago
        </Button>
      </fieldset>

      <div className={dv.formFooter}>
        <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button type="submit" variant="primary">Guardar pago</Button>
      </div>
    </form>
  );
};

const FacturasListView: React.FC<FacturasListViewProps> = ({
  facturas,
  clientes,
  remitos,
  productos,
  registrosPago,
  addPagoToFactura,
  empresaSettings,
  markFacturaAsSent,
}) => {
  const [clienteFilter, setClienteFilter] = useState('');
  const [dateFilter, setDateFilter] = useState({ from: '', to: '' });
  const [pagandoFacturaInfo, setPagandoFacturaInfo] = useState<{ factura: Factura; montoRestante: number } | null>(null);
  const [expandedFacturaId, setExpandedFacturaId] = useState<string | null>(null);
  const { showNotification } = useNotification();

  const clientesMap = useMemo(() => new Map(clientes.map(c => [c.id, c])), [clientes]);
  const clienteOptions = useMemo(() => clientes.map(c => ({
    value: c.id,
    label: c.nombre,
    searchTerms: [
      c.direccionFiscal,
      ...(c.sucursales || []).map(s => s.direccion),
      ...(c.telefonos || []).map(t => t.numero),
    ].filter(Boolean).join(' '),
  })), [clientes]);
  const remitosMap = useMemo(() => new Map(remitos.map(r => [r.id, r])), [remitos]);
  const productosMap = useMemo(() => new Map(productos.map(p => [p.id, p])), [productos]);

  const handleOpenPagoModal = useCallback((factura: Factura) => {
    const pagado = (factura.pagoIds || []).reduce((sum, id) => {
      const pago = registrosPago.find(p => p.id === id);
      return sum + (pago?.monto || 0);
    }, 0);
    const montoRestante = factura.monto - pagado;
    setPagandoFacturaInfo({ factura, montoRestante });
  }, [registrosPago]);

  const handleSavePago = (facturaId: string, fecha: string, pagos: PagoDetalle[]) => {
    try {
      addPagoToFactura(facturaId, fecha, pagos);
      setPagandoFacturaInfo(null);
      showNotification('Pago registrado con éxito.', 'success');
    } catch (e) {
      showNotification('Error al registrar el pago.', 'error');
      console.error(e);
    }
  };

  const handleDownloadPDF = async (factura: Factura) => {
    try {
      const cliente = clientesMap.get(factura.clienteId);
      if (!cliente) {
        showNotification('No se encontró el cliente de la factura.', 'error');
        return;
      }
      const remitosFactura = factura.remitosIds.map(id => remitosMap.get(id)).filter(r => r !== undefined) as Remito[];

      showNotification('Generando PDF...', 'success');
      const success = await generateInvoicePDF(factura, cliente, remitosFactura, productos, empresaSettings, 'print');

      if (!success) {
        showNotification('Error al generar el PDF.', 'error');
      } else {
        showNotification('PDF generado con éxito.', 'success');
      }
    } catch (error) {
      console.error(error);
      showNotification('Error al generar el PDF.', 'error');
    }
  };

  const handleSendEmail = async (factura: Factura) => {
    try {
      const cliente = clientesMap.get(factura.clienteId);
      if (!cliente) return;

      if (!cliente.emails || cliente.emails.length === 0) {
        showNotification('El cliente no tiene email configurado.', 'error');
        return;
      }

      const remitosFactura = factura.remitosIds.map(id => remitosMap.get(id)).filter(r => r !== undefined) as Remito[];
      showNotification('Generando PDF para envío...', 'success');

      const pdfGenerated = await generateInvoicePDF(factura, cliente, remitosFactura, productos, empresaSettings, 'email');
      if (!pdfGenerated) {
        showNotification('Error al generar el PDF. No se puede enviar el correo.', 'error');
        return;
      }

      showNotification('PDF descargado. Preparando correo...', 'success');

      const template = empresaSettings.emailTemplate || {
        asunto: 'Factura {{numero}}',
        cuerpo: 'Adjuntamos su factura.',
      };

      const remitosListText = remitosFactura.map(r => {
        const header = `- Remito N° ${r.puntoVenta}-${r.numero} (${new Date(r.fecha + 'T00:00:00').toLocaleDateString('es-AR')}):`;
        const items = r.movimientos
          .filter(m => m.entregados > 0)
          .map(m => {
            const prod = productosMap.get(m.productoId);
            return `    * ${m.entregados} x ${prod?.nombre || 'Producto'}`;
          }).join('\n');

        return items ? `${header}\n${items}` : `${header} (Sin productos entregados)`;
      }).join('\n\n');

      const replacements: Record<string, string> = {
        '{{cliente}}': cliente.nombre,
        '{{numero}}': getFormatNro(factura),
        '{{monto}}': factura.monto.toLocaleString('es-AR'),
        '{{fecha}}': new Date(factura.fecha + 'T00:00:00').toLocaleDateString('es-AR'),
        '{{empresa}}': empresaSettings.nombreFantasia || empresaSettings.nombre,
        '{{remitos}}': remitosListText,
      };

      let subject = template.asunto;
      let body = template.cuerpo;

      Object.entries(replacements).forEach(([key, value]) => {
        subject = subject.replace(new RegExp(key, 'g'), value);
        body = body.replace(new RegExp(key, 'g'), value);
      });

      setTimeout(() => {
        const encodedSubject = encodeURIComponent(subject);
        const encodedBody = encodeURIComponent(body).replace(/%0A/g, '%0D%0A');
        const mailtoLink = `mailto:${cliente.emails![0]}?subject=${encodedSubject}&body=${encodedBody}`;

        const link = document.createElement('a');
        link.href = mailtoLink;
        link.target = '_self';
        link.click();

        markFacturaAsSent(factura.id);
        showNotification('Cliente de correo abierto. Adjunte el PDF descargado.', 'success');
      }, 3000);
    } catch (error) {
      console.error(error);
      showNotification('Error al preparar el envío.', 'error');
    }
  };

  const filteredFacturas = useMemo(() => {
    return facturas.filter(f => {
      const clienteMatch = !clienteFilter || f.clienteId === clienteFilter;
      if (!clienteMatch) return false;

      const facturaDate = new Date(f.fecha + 'T00:00:00');
      const fromDate = dateFilter.from ? new Date(dateFilter.from + 'T00:00:00') : null;
      const toDate = dateFilter.to ? new Date(dateFilter.to + 'T00:00:00') : null;

      if (fromDate && facturaDate < fromDate) return false;
      if (toDate && facturaDate > toDate) return false;

      return true;
    }).sort((a, b) => {
      const dateComparison = new Date(b.fecha + 'T00:00:00').getTime() - new Date(a.fecha + 'T00:00:00').getTime();
      if (dateComparison !== 0) return dateComparison;

      const aNum = a.numeroComprobante !== undefined ? a.numeroComprobante : parseInt((a.numero || '').replace(/\D/g, '')) || 0;
      const bNum = b.numeroComprobante !== undefined ? b.numeroComprobante : parseInt((b.numero || '').replace(/\D/g, '')) || 0;
      return bNum - aNum;
    });
  }, [facturas, clienteFilter, dateFilter]);

  const getEstadoBadge = (estado: EstadoFactura) => {
    switch (estado) {
      case EstadoFactura.PAGADO:
        return { text: 'Pagado', cls: dv.badgeSuccess };
      case EstadoFactura.PAGADO_PARCIAL:
        return { text: 'Parcial', cls: dv.badgeWarning };
      case EstadoFactura.PENDIENTE:
        return { text: 'Pendiente', cls: dv.badgeDanger };
      default:
        return { text: estado, cls: dv.badgeMuted };
    }
  };

  return (
    <div className={dv.container}>
      <div className={dv.headerRow}>
        <div>
          <h1 className={dv.title}>Listado de Facturas</h1>
          <p className={dv.subtitle}>{filteredFacturas.length} comprobante(s) encontrado(s)</p>
        </div>
      </div>

      <Card>
        <div className={styles.filterRow}>
          <SearchableSelect
            label="Cliente"
            options={clienteOptions}
            value={clienteFilter}
            onChange={setClienteFilter}
            placeholder="Todos los Clientes"
          />
          <Input
            type="date"
            label="Desde"
            value={dateFilter.from}
            onChange={(e) => setDateFilter(prev => ({ ...prev, from: e.target.value }))}
          />
          <Input
            type="date"
            label="Hasta"
            value={dateFilter.to}
            onChange={(e) => setDateFilter(prev => ({ ...prev, to: e.target.value }))}
          />
          <Button variant="secondary" onClick={() => { setClienteFilter(''); setDateFilter({ from: '', to: '' }); }}>
            Limpiar
          </Button>
        </div>

        <div className={styles.invoiceList}>
          {filteredFacturas.map(factura => {
            const isExpanded = expandedFacturaId === factura.id;
            const pagado = (factura.pagoIds || []).reduce((sum, id) => sum + (registrosPago.find(p => p.id === id)?.monto || 0), 0);
            const saldo = factura.monto - pagado;
            const badge = getEstadoBadge(factura.estado);

            return (
              <div key={factura.id} className={styles.invoiceCard}>
                <div
                  className={styles.invoiceRow}
                  onClick={() => setExpandedFacturaId(isExpanded ? null : factura.id)}
                >
                  <div className={styles.invoiceFields}>
                    <div>
                      <p className={styles.fieldLabel}>Fecha</p>
                      <p className={styles.fieldValue}>
                        {new Date(factura.fecha + 'T00:00:00').toLocaleDateString('es-AR')}
                      </p>
                    </div>
                    <div>
                      <p className={styles.fieldLabel}>Número</p>
                      <p className={`${styles.fieldValue} ${dv.mono}`} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {getFormatNro(factura)}
                        {factura.enviada && <Mail size={13} style={{ color: 'var(--color-success)' }} />}
                      </p>
                    </div>
                    <div>
                      <p className={styles.fieldLabel}>Cliente</p>
                      <p className={styles.fieldValue}>{clientesMap.get(factura.clienteId)?.nombre || 'N/A'}</p>
                    </div>
                    <div>
                      <p className={styles.fieldLabel}>Monto</p>
                      <p className={styles.fieldValue}>{formatCurrency(factura.monto)}</p>
                    </div>
                    <div>
                      <p className={styles.fieldLabel}>Estado</p>
                      <span className={`${dv.badge} ${badge.cls}`}>{badge.text}</span>
                    </div>
                  </div>

                  <div className={dv.actionGroup} onClick={e => e.stopPropagation()}>
                    {factura.estado !== EstadoFactura.PAGADO && factura.estado !== EstadoFactura.ANULADO && (
                      <Button variant="primary" size="sm" onClick={() => handleOpenPagoModal(factura)}>
                        Pagar
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleDownloadPDF(factura)}
                      title="Descargar PDF (Impresión)"
                      aria-label="Descargar PDF"
                    >
                      <Printer size={15} />
                    </Button>
                    <Button
                      variant={factura.enviada ? 'secondary' : 'ghost'}
                      size="sm"
                      onClick={() => handleSendEmail(factura)}
                      title="Enviar por Email"
                      aria-label="Enviar por Email"
                    >
                      <Mail size={15} style={factura.enviada ? { color: 'var(--color-success)' } : undefined} />
                    </Button>
                    <ChevronDown
                      size={16}
                      style={{
                        color: 'var(--color-text-muted)',
                        transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 150ms ease',
                      }}
                    />
                  </div>
                </div>

                {isExpanded && (
                  <div className={styles.invoiceDetails}>
                    <div className={dv.grid2}>
                      <div>
                        <p className={dv.kpiLabel}>Remitos incluidos</p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {factura.remitosIds.map(remitoId => {
                            const remito = remitosMap.get(remitoId);
                            return (
                              <div key={remitoId} className={styles.detailItem}>
                                <span className={dv.mono}>
                                  Remito {remito ? `${remito.puntoVenta}-${remito.numero}` : 'N/A'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <p className={dv.kpiLabel}>Pagos registrados</p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {(factura.pagoIds || []).length > 0 ? (
                            (factura.pagoIds || []).map(pagoId => {
                              const pago = registrosPago.find(p => p.id === pagoId);
                              return (
                                <div key={pagoId} className={styles.detailItem}>
                                  <span>
                                    {pago?.metodo} ({pago ? new Date(pago.fecha + 'T00:00:00').toLocaleDateString('es-AR') : ''})
                                  </span>
                                  <strong>{formatCurrency(pago?.monto || 0)}</strong>
                                </div>
                              );
                            })
                          ) : (
                            <p className={dv.mutedCell}>Sin pagos registrados.</p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className={styles.summaryStrip}>
                      <div>
                        <span className={styles.summaryLabel}>Total facturado</span>
                        <p className={styles.summaryValue}>{formatCurrency(factura.monto)}</p>
                      </div>
                      <div>
                        <span className={styles.summaryLabel}>Total pagado</span>
                        <p className={styles.summaryValue} style={{ color: 'var(--color-success)' }}>
                          {formatCurrency(pagado)}
                        </p>
                      </div>
                      <div>
                        <span className={styles.summaryLabel}>Saldo pendiente</span>
                        <p className={styles.summaryValue} style={{ color: 'var(--color-danger)' }}>
                          {formatCurrency(saldo)}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {filteredFacturas.length === 0 && (
            <div className={dv.empty}>No se encontraron facturas con los filtros seleccionados.</div>
          )}
        </div>
      </Card>

      {pagandoFacturaInfo && (
        <Modal isOpen={!!pagandoFacturaInfo} onClose={() => setPagandoFacturaInfo(null)}>
          <PagoFacturaForm
            factura={pagandoFacturaInfo.factura}
            montoRestante={pagandoFacturaInfo.montoRestante}
            onSave={handleSavePago}
            onClose={() => setPagandoFacturaInfo(null)}
          />
        </Modal>
      )}
    </div>
  );
};

export default FacturasListView;
