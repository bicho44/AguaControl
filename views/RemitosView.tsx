import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  Cog,
  Download,
  Eye,
  EyeOff,
  FileDown,
  HelpCircle,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Remito,
  Cliente,
  Usuario,
  PagoDetalle,
  RegistroPago,
  Rol,
  TipoVendedor,
  CausaRecambio,
  TipoProducto,
  DiaSemana,
  EmpresaSettings,
} from '../types';
import Modal from '../components/Modal';
import { useNotification } from '../context/NotificationContext';
import SearchableSelect from '../components/SearchableSelect';
import { Button, Card, Input, Select } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';
import styles from './RemitosView.module.css';
import MarkdownPreview from '../components/ui/MarkdownPreview';
import RemitoForm from '../components/RemitoForm';
import { getLocalDateString } from '../utils/dateUtils';

type PaymentStatus = 'facturado' | 'pagado' | 'pagado_parcial' | 'pendiente' | 'gratis' | 'ajuste';
type PaymentStatusFilter = 'todos' | 'pendiente' | 'pagado' | 'facturado' | 'ajuste';

interface RemitosViewProps {
  remitos: Remito[];
  clientes: Cliente[];
  vendedores: Usuario[];
  productos: any[];
  registrosPago: RegistroPago[];
  currentUser: Usuario;
  addRemito: (remito: Omit<Remito, 'id' | 'pagoIds' | 'facturaId'> & { pagos?: PagoDetalle[] }) => Promise<void>;
  updateRemito: (remito: Remito & { pagos?: PagoDetalle[] }) => Promise<void>;
  deleteRemito: (remitoId: string) => Promise<void>;
  addCliente: (cliente: Omit<Cliente, 'id' | 'estado'>) => Promise<string>;
  causasRecambio: CausaRecambio[];
  empresaSettings: EmpresaSettings;
  facturas?: any[];
  addPagoToFactura?: (facturaId: string, fecha: string, pagos: PagoDetalle[]) => Promise<void>;
}

const ShortcutsHelp: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => (
  <Modal isOpen={isOpen} onClose={onClose}>
    <div className={dv.form}>
      <h3 className={dv.title}>Atajos de teclado</h3>
      <div className={dv.form} style={{ gap: 'var(--space-2)' }}>
        <div className={styles.shortcutRow}>
          <span>Nuevo remito</span>
          <kbd className={styles.kbd}>Alt + N</kbd>
        </div>
        <div className={styles.shortcutRow}>
          <span>Guardar remito</span>
          <kbd className={styles.kbd}>Ctrl + Enter</kbd>
        </div>
        <div className={styles.shortcutRow}>
          <span>Agregar producto</span>
          <kbd className={styles.kbd}>Alt + I</kbd>
        </div>
        <div className={styles.shortcutRow}>
          <span>Agregar pago</span>
          <kbd className={styles.kbd}>Alt + P</kbd>
        </div>
      </div>
      <p className={dv.mutedCell} style={{ textAlign: 'center', margin: 0 }}>
        En Mac, &ldquo;Alt&rdquo; corresponde a la tecla Option (⌥).
      </p>
    </div>
  </Modal>
);

const ReassignModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  vendedores: Usuario[];
  remitos: Remito[];
  onReassign: (remitoIds: string[], newVendedorId: string) => Promise<void>;
}> = ({ isOpen, onClose, vendedores, remitos, onReassign }) => {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [oldVendedorId, setOldVendedorId] = useState('');
  const [newVendedorId, setNewVendedorId] = useState('');
  const [excludeAdjustments, setExcludeAdjustments] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);

  const affectedRemitos = useMemo(() => {
    if (!fromDate || !toDate || !newVendedorId) return [];
    const start = new Date(fromDate + 'T00:00:00').getTime();
    const end = new Date(toDate + 'T23:59:59').getTime();

    return remitos.filter(r => {
      const d = new Date(r.fecha + 'T00:00:00').getTime();
      const dateMatch = d >= start && d <= end;
      const vendorMatch = !oldVendedorId || r.vendedorId === oldVendedorId;
      const isAdjustment = !!r.esAjuste || (r.numero && r.numero.toString().startsWith('INI'));
      if (excludeAdjustments && isAdjustment) return false;
      return dateMatch && vendorMatch && r.vendedorId !== newVendedorId;
    });
  }, [remitos, fromDate, toDate, oldVendedorId, newVendedorId, excludeAdjustments]);

  const handleConfirm = async () => {
    setIsProcessing(true);
    await onReassign(affectedRemitos.map(r => r.id), newVendedorId);
    setIsProcessing(false);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div className={dv.form}>
        <div>
          <h2 className={dv.title}>Reasignación masiva</h2>
          <p className={dv.subtitle}>Reasigna remitos de un vendedor a otro en un rango de fechas.</p>
        </div>

        <div className={dv.grid2}>
          <Input type="date" label="Desde" value={fromDate} onChange={e => setFromDate(e.target.value)} />
          <Input type="date" label="Hasta" value={toDate} onChange={e => setToDate(e.target.value)} />
        </div>

        <Select
          label="Vendedor original (opcional)"
          value={oldVendedorId}
          onChange={e => setOldVendedorId(e.target.value)}
          options={[{ value: '', label: 'Cualquiera' }, ...vendedores.map(v => ({ value: v.id, label: v.nombre }))]}
        />
        <Select
          label="Nuevo vendedor asignado"
          value={newVendedorId}
          onChange={e => setNewVendedorId(e.target.value)}
          options={[{ value: '', label: 'Seleccionar...' }, ...vendedores.map(v => ({ value: v.id, label: v.nombre }))]}
        />

        <label className={dv.checkRow}>
          <input
            type="checkbox"
            checked={excludeAdjustments}
            onChange={e => setExcludeAdjustments(e.target.checked)}
            className={styles.checkbox}
          />
          <span>Excluir cargas iniciales (INI-XXXX) y ajustes de stock</span>
        </label>

        <div className={`${dv.banner} ${dv.bannerWarning}`}>
          {affectedRemitos.length > 0
            ? `Se actualizarán ${affectedRemitos.length} remitos.`
            : 'No hay remitos que coincidan.'}
        </div>

        <div className={dv.formFooter}>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleConfirm} disabled={affectedRemitos.length === 0 || isProcessing}>
            {isProcessing ? 'Aplicando...' : 'Aplicar cambios'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

const PaymentStatusBadge: React.FC<{ remito: any }> = ({ remito }) => {
  if (remito.esAjuste) return <span className={`${dv.badge} ${dv.badgeMuted}`}>Carga inicial</span>;
  switch (remito.paymentStatus) {
    case 'facturado':
      return <span className={`${dv.badge} ${dv.badgeWarning}`}>Facturado</span>;
    case 'pagado':
      return <span className={`${dv.badge} ${dv.badgeSuccess}`}>Pagado</span>;
    case 'pagado_parcial':
      return <span className={`${dv.badge} ${dv.badgeInfo}`}>Parcial</span>;
    default:
      return <span className={`${dv.badge} ${dv.badgeDanger}`}>Pendiente</span>;
  }
};

const RemitosView: React.FC<RemitosViewProps> = ({
  remitos,
  clientes,
  vendedores,
  productos,
  registrosPago,
  currentUser,
  addRemito,
  updateRemito,
  deleteRemito,
  addCliente,
  causasRecambio,
  empresaSettings,
  facturas = [],
  addPagoToFactura,
}) => {
  const [activeTab, setActiveTab] = useState<'listado' | 'balance'>('listado');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRemito, setEditingRemito] = useState<any>(null);
  const [clienteFilter, setClienteFilter] = useState('');
  const [remitoNumberFilter, setRemitoNumberFilter] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<PaymentStatusFilter>('todos');
  const [showVentaCaja, setShowVentaCaja] = useState(false);
  const [dateFilter, setDateFilter] = useState({ from: '', to: '' });
  const [balanceFilter, setBalanceFilter] = useState<'todos' | 'perdidos' | 'recuperados' | 'ambos'>('todos');
  const [showRemitosColumn, setShowRemitosColumn] = useState(true);
  const [expandedRemitoId, setExpandedRemitoId] = useState<string | null>(null);
  const { showNotification } = useNotification();
  const [formInstanceId, setFormInstanceId] = useState(0);
  const [remitoParaBorrar, setRemitoParaBorrar] = useState<Remito | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showReassignModal, setShowReassignModal] = useState(false);
  const [stickyVendedorId, setStickyVendedorId] = useState<string>(currentUser.id);

  const clientesMap = useMemo(() => new Map(clientes.map(c => [c.id, c])), [clientes]);
  const vendedoresMap = useMemo(() => new Map(vendedores.map(v => [v.id, v])), [vendedores]);
  const productosMap = useMemo(() => new Map(productos.map(p => [p.id, p])), [productos]);

  const visibleClientes = useMemo(() => {
    if (currentUser.tipo === TipoVendedor.EXTERNO) {
      return clientes.filter(c => c.creadoPor === currentUser.id);
    }
    return clientes;
  }, [clientes, currentUser]);

  const filterClienteOptions = useMemo(() => [
    { value: '', label: 'Todos' },
    ...visibleClientes.map(c => ({
      value: c.id,
      label: c.nombre,
      searchTerms: [
        c.direccionFiscal,
        ...(c.sucursales || []).map(s => s.direccion),
        ...(c.telefonos || []).map(t => t.numero),
      ].filter(Boolean).join(' '),
    })),
  ], [visibleClientes]);

  const pagosMap = useMemo(() => {
    const map = new Map<string, RegistroPago[]>();
    registrosPago.forEach(pago => {
      if (pago.origen.tipo === 'remito') {
        const remitoId = pago.origen.id;
        if (!map.has(remitoId)) map.set(remitoId, []);
        map.get(remitoId)!.push(pago);
      }
    });
    return map;
  }, [registrosPago]);

  const getRemitoTotal = useCallback((r: Remito) => {
    if (r.esAjuste) return 0;
    let preciosEspecialesMap = new Map<string, number>();
    let defaultPriceType: 'lista' | 'reventa' = 'lista';

    if (r.clienteId) {
      const cliente = clientesMap.get(r.clienteId);
      if (cliente) {
        preciosEspecialesMap = new Map(cliente.preciosEspeciales?.map(p => [p.productoId, p.precio]));
      }
    } else if (r.vendedorId) {
      const vendedor = vendedoresMap.get(r.vendedorId);
      if (vendedor) {
        preciosEspecialesMap = new Map(vendedor.preciosEspeciales?.map(p => [p.productoId, p.precio]));
        if (vendedor.tipo === TipoVendedor.EXTERNO) defaultPriceType = 'reventa';
      }
    }

    return r.movimientos.reduce((total, mov) => {
      const prod = productosMap.get(mov.productoId);
      if (!prod) return total;
      const precioSugerido = defaultPriceType === 'reventa' ? (prod.precioReventa || prod.precio) : prod.precio;
      const precio = mov.precioUnitario ?? preciosEspecialesMap.get(mov.productoId) ?? precioSugerido;
      return total + mov.entregados * precio;
    }, 0);
  }, [clientesMap, vendedoresMap, productosMap]);

  const processedRemitos = useMemo(() => remitos.map(r => {
    const pagos = pagosMap.get(r.id) || [];
    const totalPagado = pagos.reduce((sum, p) => sum + p.monto, 0);
    const totalRemito = getRemitoTotal(r);
    const cliente = clientesMap.get(r.clienteId);
    let status: PaymentStatus = 'pendiente';
    if (r.esAjuste) status = 'ajuste';
    else if (cliente?.tieneCuentaCorriente) status = r.facturaId ? 'facturado' : 'pendiente';
    else {
      const deuda = totalRemito - totalPagado;
      if (totalRemito <= 0.01) status = 'gratis';
      else if (deuda <= 0.01) status = 'pagado';
      else if (totalPagado > 0) status = 'pagado_parcial';
    }
    return {
      ...r,
      totalPagado,
      totalRemito,
      paymentStatus: status,
      canBeDeleted: !r.pagoIds?.length && !r.facturaId,
      canBeEdited: !r.facturaId,
    };
  }), [remitos, pagosMap, getRemitoTotal, clientesMap]);

  const filteredRemitos = useMemo(() => processedRemitos.filter(r => {
    if (!showVentaCaja && r.esVentaMostrador) return false;
    if (currentUser.rol === Rol.REPARTIDOR && r.vendedorId !== currentUser.id) return false;
    if (clienteFilter && r.clienteId !== clienteFilter) return false;
    if (paymentStatusFilter !== 'todos' && r.paymentStatus !== paymentStatusFilter) return false;

    const remitoDate = new Date(r.fecha + 'T00:00:00');
    const fromDate = dateFilter.from ? new Date(dateFilter.from + 'T00:00:00') : null;
    const toDate = dateFilter.to ? new Date(dateFilter.to + 'T00:00:00') : null;
    if (fromDate && remitoDate < fromDate) return false;
    if (toDate && remitoDate > toDate) return false;

    if (remitoNumberFilter) {
      const search = remitoNumberFilter.toLowerCase().replace(/-/g, '').trim();
      const pto = (r.puntoVenta || '').toString().toLowerCase();
      const num = (r.numero || '').toString().toLowerCase();
      const fullPadded = `${pto.padStart(4, '0')}${num.padStart(8, '0')}`;
      const rawCombined = `${pto}${num}`;
      if (!fullPadded.includes(search) && !rawCombined.includes(search) && !num.includes(search)) return false;
    }

    return true;
  }).sort((a, b) => {
    const dateA = new Date(a.fecha + 'T00:00:00').getTime();
    const dateB = new Date(b.fecha + 'T00:00:00').getTime();
    if (dateB !== dateA) return dateB - dateA;
    const ptoA = parseInt(a.puntoVenta) || 0;
    const ptoB = parseInt(b.puntoVenta) || 0;
    if (ptoB !== ptoA) return ptoB - ptoA;
    return (parseInt(b.numero) || 0) - (parseInt(a.numero) || 0);
  }), [processedRemitos, showVentaCaja, clienteFilter, remitoNumberFilter, paymentStatusFilter, dateFilter, currentUser]);

  const returnableProducts = useMemo(() => productos.filter(p => p.tipo === TipoProducto.RETORNABLE), [productos]);
  const returnableProductIds = useMemo(() => new Set(returnableProducts.map(p => p.id)), [returnableProducts]);

  const balanceData = useMemo(() => {
    const stats: Record<string, {
      entregados: number;
      recibidos: number;
      remitosCount: number;
      detalles: Record<string, { entregados: number; recibidos: number }>;
    }> = {};

    filteredRemitos.forEach(r => {
      const isAdjustment = !!r.esAjuste || (r.numero && r.numero.toString().startsWith('INI'));
      if (isAdjustment) return;
      if (!stats[r.clienteId]) stats[r.clienteId] = { entregados: 0, recibidos: 0, remitosCount: 0, detalles: {} };

      let hasReturnable = false;
      r.movimientos.forEach(m => {
        if (returnableProductIds.has(m.productoId)) {
          stats[r.clienteId].entregados += m.entregados;
          stats[r.clienteId].recibidos += m.recibidos;
          if (!stats[r.clienteId].detalles[m.productoId]) {
            stats[r.clienteId].detalles[m.productoId] = { entregados: 0, recibidos: 0 };
          }
          stats[r.clienteId].detalles[m.productoId].entregados += m.entregados;
          stats[r.clienteId].detalles[m.productoId].recibidos += m.recibidos;
          hasReturnable = true;
        }
      });
      if (hasReturnable) stats[r.clienteId].remitosCount++;
    });

    return Object.entries(stats)
      .map(([clienteId, data]) => ({
        clienteId,
        cliente: clientesMap.get(clienteId),
        ...data,
        balance: data.entregados - data.recibidos,
      }))
      .filter(item => {
        if (item.entregados === 0 && item.recibidos === 0) return false;
        if (balanceFilter === 'perdidos') return item.balance > 0;
        if (balanceFilter === 'recuperados') return item.balance < 0;
        if (balanceFilter === 'ambos') return item.balance !== 0;
        return true;
      })
      .sort((a, b) => b.balance - a.balance);
  }, [filteredRemitos, returnableProductIds, clientesMap, balanceFilter]);

  const periodTotalsByProduct = useMemo(() => {
    const totals: Record<string, { entregados: number; recibidos: number; balance: number }> = {};
    balanceData.forEach(d => {
      (Object.entries(d.detalles) as [string, { entregados: number; recibidos: number }][]).forEach(([prodId, det]) => {
        if (!totals[prodId]) totals[prodId] = { entregados: 0, recibidos: 0, balance: 0 };
        totals[prodId].entregados += det.entregados;
        totals[prodId].recibidos += det.recibidos;
        totals[prodId].balance += det.entregados - det.recibidos;
      });
    });
    return totals;
  }, [balanceData]);

  const stockPlantaSummary = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    const remitosToday = remitos.filter(r => r.fecha === today);
    const todayStats: Record<string, { entregados: number; recibidos: number }> = {};

    remitosToday.forEach(r => {
      r.movimientos.forEach(m => {
        if (returnableProductIds.has(m.productoId)) {
          if (!todayStats[m.productoId]) todayStats[m.productoId] = { entregados: 0, recibidos: 0 };
          todayStats[m.productoId].entregados += m.entregados;
          todayStats[m.productoId].recibidos += m.recibidos;
        }
      });
    });

    return returnableProducts.map(p => ({
      id: p.id,
      nombre: p.nombre,
      stock: p.stockPlanta || 0,
      envases: p.stockEnvases || 0,
      hoyEntregados: todayStats[p.id]?.entregados || 0,
      hoyRecibidos: todayStats[p.id]?.recibidos || 0,
    }));
  }, [returnableProducts, remitos, returnableProductIds]);

  const getNextAvailableNumber = useCallback((pto: string, startNum: number) => {
    let current = startNum;
    const ptoRemitos = remitos.filter(r => r.puntoVenta === pto);
    const usedNumbers = new Set(ptoRemitos.map(r => parseInt(r.numero) || 0));
    while (usedNumbers.has(current)) current++;
    return current;
  }, [remitos]);

  const handleSave = async (r: any) => {
    try {
      if (r.vendedorId) setStickyVendedorId(r.vendedorId);
      if (r.id) {
        await updateRemito(r);
        showNotification('Actualizado.', 'success');
        setIsFormOpen(false);
      } else {
        await addRemito(r);
        showNotification('Guardado.', 'success');
        const nextNum = getNextAvailableNumber(r.puntoVenta, (parseInt(r.numero) || 0) + 1);
        setEditingRemito({
          fecha: r.fecha,
          puntoVenta: r.puntoVenta,
          numero: nextNum.toString(),
          movimientos: [{ productoId: '', entregados: 0, recibidos: 0 }],
          pagos: [],
          vendedorId: r.vendedorId || stickyVendedorId,
        });
        setFormInstanceId(prev => prev + 1);
      }
    } catch {
      showNotification('Error.', 'error');
    }
  };

  const handleReassign = async (remitoIds: string[], newVendorId: string) => {
    try {
      await Promise.all(remitoIds.map(id => {
        const remito = remitos.find(r => r.id === id);
        return remito ? updateRemito({ ...remito, vendedorId: newVendorId }) : Promise.resolve();
      }));
      showNotification('Remitos reasignados con éxito.', 'success');
    } catch {
      showNotification('Error al reasignar.', 'error');
    }
  };

  const openNewModal = useCallback(() => {
    const lastRemito = [...remitos].sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())[0];
    setEditingRemito({
      fecha: getLocalDateString(),
      puntoVenta: lastRemito?.puntoVenta || '1',
      numero: '',
      movimientos: [{ productoId: '', entregados: 0, recibidos: 0 }],
      pagos: [],
      vendedorId: stickyVendedorId,
    });
    setFormInstanceId(prev => prev + 1);
    setIsFormOpen(true);
  }, [remitos, stickyVendedorId]);

  const handleAddClienteWrapper = async (c: any) => {
    if (!addCliente) return '';
    return await addCliente({ ...c, creadoPor: currentUser.id });
  };

  useEffect(() => {
    const handleGlobalKeys = (e: KeyboardEvent) => {
      if (e.altKey && (e.code === 'KeyN' || e.key === 'n' || e.key === 'N') && !isFormOpen) {
        e.preventDefault();
        openNewModal();
      }
    };
    window.addEventListener('keydown', handleGlobalKeys);
    return () => window.removeEventListener('keydown', handleGlobalKeys);
  }, [isFormOpen, openNewModal]);

  const handleDeleteConfirm = async () => {
    if (!remitoParaBorrar) return;
    try {
      await deleteRemito(remitoParaBorrar.id);
      showNotification('Remito eliminado.', 'success');
      setRemitoParaBorrar(null);
    } catch {
      showNotification('Error al eliminar.', 'error');
    }
  };

  const handleExportPdf = () => {
    const doc = new jsPDF();
    const days = [DiaSemana.LUNES, DiaSemana.MARTES, DiaSemana.MIERCOLES, DiaSemana.JUEVES, DiaSemana.VIERNES, DiaSemana.SABADO, DiaSemana.DOMINGO];

    doc.setFontSize(20);
    doc.setTextColor(0, 102, 204);
    doc.text('REPORTE DE ENVASES PENDIENTES', 14, 20);

    if (empresaSettings.logo) {
      try {
        const imgProps = doc.getImageProperties(empresaSettings.logo);
        const ratio = imgProps.width / imgProps.height;
        let imgWidth = 40;
        let imgHeight = imgWidth / ratio;
        if (imgHeight > 25) {
          imgHeight = 25;
          imgWidth = imgHeight * ratio;
        }
        doc.addImage(empresaSettings.logo, 'PNG', 196 - imgWidth, 10, imgWidth, imgHeight);
      } catch (e) {
        console.error('Error adding logo to PDF', e);
      }
    }

    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text(`Generado el: ${new Date().toLocaleDateString('es-AR')}`, 14, 27);
    doc.text(`Período: ${dateFilter.from || 'Inicio'} al ${dateFilter.to || 'Hoy'}`, 14, 32);
    doc.setDrawColor(200, 200, 200);
    doc.line(14, 38, 196, 38);
    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.text('RESUMEN DEL PERÍODO POR PRODUCTO:', 14, 45);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');

    let summaryY = 52;
    (Object.entries(periodTotalsByProduct) as [string, { entregados: number; recibidos: number; balance: number }][]).forEach(([prodId, totals]) => {
      const prod = productosMap.get(prodId);
      if (summaryY > 260) {
        doc.addPage();
        summaryY = 20;
      }
      doc.setTextColor(0, 0, 0);
      doc.text(`${prod?.nombre || 'N/A'}:`, 14, summaryY);
      doc.setTextColor(0, 102, 204);
      doc.text(`Entregados: ${totals.entregados}`, 70, summaryY);
      doc.setTextColor(100, 100, 100);
      doc.text(`Recibidos: ${totals.recibidos}`, 110, summaryY);
      doc.setTextColor(totals.balance > 0 ? 200 : 0, totals.balance < 0 ? 150 : 0, 0);
      doc.text(`Balance: ${totals.balance > 0 ? '+' : ''}${totals.balance}`, 150, summaryY);
      summaryY += 6;
    });

    doc.setTextColor(0, 0, 0);
    doc.line(14, summaryY + 2, 196, summaryY + 2);
    let currentY = summaryY + 12;

    const mapRows = (list: typeof balanceData) => list.map(d => {
      const entregadosDetalle = (Object.entries(d.detalles) as [string, { entregados: number; recibidos: number }][])
        .filter(([_, det]) => det.entregados > 0)
        .map(([prodId, det]) => `${productosMap.get(prodId)?.abreviatura || productosMap.get(prodId)?.nombre}: ${det.entregados}`)
        .join('\n');
      const recibidosDetalle = (Object.entries(d.detalles) as [string, { entregados: number; recibidos: number }][])
        .filter(([_, det]) => det.recibidos > 0)
        .map(([prodId, det]) => `${productosMap.get(prodId)?.abreviatura || productosMap.get(prodId)?.nombre}: ${det.recibidos}`)
        .join('\n');
      return [
        d.cliente?.nombre || 'N/A',
        d.cliente?.sucursales[0]?.direccion || '',
        { content: entregadosDetalle || '0', styles: { fontSize: 7 } },
        { content: recibidosDetalle || '0', styles: { fontSize: 7 } },
        { content: d.balance > 0 ? `+${d.balance}` : d.balance, styles: { fontStyle: 'bold' as const, textColor: (d.balance > 0 ? [200, 0, 0] : [0, 150, 0]) as [number, number, number] } },
      ];
    });

    days.forEach(day => {
      const clientsForDay = balanceData.filter(d => d.cliente?.sucursales.some(suc => suc.diasReparto?.includes(day)));
      if (clientsForDay.length > 0) {
        if (currentY > 230) {
          doc.addPage();
          currentY = 20;
        }
        doc.setFontSize(14);
        doc.setTextColor(0, 102, 204);
        doc.text(`REPARTO: ${day.toUpperCase()}`, 14, currentY);
        doc.setTextColor(0, 0, 0);
        autoTable(doc, {
          startY: currentY + 5,
          head: [['Cliente', 'Dirección', 'Entregados', 'Recibidos', 'Balance']],
          body: mapRows(clientsForDay),
          theme: 'grid',
          headStyles: { fillColor: [0, 102, 204], fontSize: 9 },
          bodyStyles: { fontSize: 8 },
          columnStyles: { 2: { halign: 'center' }, 3: { halign: 'center' }, 4: { halign: 'center' } },
          margin: { left: 14, right: 14 },
        });
        currentY = (doc as any).lastAutoTable.finalY + 15;
      }
    });

    const clientsNoDay = balanceData.filter(d => !d.cliente?.sucursales.some(suc => suc.diasReparto && suc.diasReparto.length > 0));
    if (clientsNoDay.length > 0) {
      if (currentY > 230) {
        doc.addPage();
        currentY = 20;
      }
      doc.setFontSize(14);
      doc.setTextColor(100, 100, 100);
      doc.text('CLIENTES SIN DÍA ASIGNADO', 14, currentY);
      doc.setTextColor(0, 0, 0);
      autoTable(doc, {
        startY: currentY + 5,
        head: [['Cliente', 'Dirección', 'Entregados', 'Recibidos', 'Balance']],
        body: mapRows(clientsNoDay),
        theme: 'grid',
        headStyles: { fillColor: [100, 100, 100], fontSize: 9 },
        bodyStyles: { fontSize: 8 },
        columnStyles: { 2: { halign: 'center' }, 3: { halign: 'center' }, 4: { halign: 'center' } },
        margin: { left: 14, right: 14 },
      });
    }

    doc.save(`balance_envases_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  const handleExportCsv = () => {
    const csvRows = [
      ['RESUMEN DEL PERÍODO POR PRODUCTO'],
      ['Producto', 'Entregados', 'Recibidos', 'Balance Neto'],
    ];
    (Object.entries(periodTotalsByProduct) as [string, { entregados: number; recibidos: number; balance: number }][]).forEach(([prodId, totals]) => {
      const prod = productosMap.get(prodId);
      csvRows.push([`"${prod?.nombre || 'N/A'}"`, totals.entregados.toString(), totals.recibidos.toString(), totals.balance.toString()]);
    });
    csvRows.push([]);
    csvRows.push(['DETALLE POR CLIENTE']);
    const headers = ['Cliente', 'Dirección'];
    if (showRemitosColumn) headers.push('Remitos');
    headers.push('Entregados (Detalle)', 'Recibidos (Detalle)', 'Balance (Detalle)');
    csvRows.push(headers);

    balanceData.forEach(d => {
      const entregadosDetalle = (Object.entries(d.detalles) as [string, { entregados: number; recibidos: number }][])
        .filter(([_, det]) => det.entregados > 0)
        .map(([prodId, det]) => `${productosMap.get(prodId)?.abreviatura || productosMap.get(prodId)?.nombre}: ${det.entregados}`)
        .join(' | ');
      const recibidosDetalle = (Object.entries(d.detalles) as [string, { entregados: number; recibidos: number }][])
        .filter(([_, det]) => det.recibidos > 0)
        .map(([prodId, det]) => `${productosMap.get(prodId)?.abreviatura || productosMap.get(prodId)?.nombre}: ${det.recibidos}`)
        .join(' | ');
      const balanceDetalle = (Object.entries(d.detalles) as [string, { entregados: number; recibidos: number }][])
        .map(([prodId, det]) => {
          const bal = det.entregados - det.recibidos;
          return bal === 0 ? null : `${productosMap.get(prodId)?.abreviatura || productosMap.get(prodId)?.nombre}: ${bal > 0 ? '+' : ''}${bal}`;
        })
        .filter(Boolean)
        .join(' | ');

      const row = [`"${d.cliente?.nombre || 'N/A'}"`, `"${d.cliente?.sucursales[0]?.direccion || ''}"`];
      if (showRemitosColumn) row.push(d.remitosCount.toString());
      row.push(`"${entregadosDetalle || '0'}"`, `"${recibidosDetalle || '0'}"`, `"${balanceDetalle || '0'}"`);
      csvRows.push(row);
    });

    const csv = csvRows.map(row => row.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `balance_envases_${dateFilter.from || 'inicio'}_${dateFilter.to || 'fin'}.csv`;
    link.click();
  };

  if (isFormOpen) {
    return (
      <div className={dv.container}>
        <div className={styles.backHeader}>
          <Button variant="ghost" size="sm" onClick={() => setIsFormOpen(false)} aria-label="Volver">
            <ArrowLeft size={18} />
          </Button>
          <h1 className={dv.title}>Gestionar remito</h1>
          <Button variant="ghost" size="sm" onClick={() => setShowShortcuts(true)} title="Atajos de teclado" style={{ marginLeft: 'auto' }}>
            <HelpCircle size={18} />
          </Button>
        </div>
        <Card>
          <RemitoForm
            key={formInstanceId}
            remito={editingRemito}
            clientes={visibleClientes}
            vendedores={vendedores}
            productos={productos}
            currentUser={currentUser}
            onSave={handleSave}
            onAddCliente={handleAddClienteWrapper}
            onClose={() => setIsFormOpen(false)}
            remitos={remitos}
            registrosPago={registrosPago}
            isReadOnly={!!editingRemito?.facturaId}
            causasRecambio={causasRecambio}
            facturas={facturas}
            onAddPagoToFactura={addPagoToFactura}
            onVendedorChange={setStickyVendedorId}
          />
        </Card>
        <ShortcutsHelp isOpen={showShortcuts} onClose={() => setShowShortcuts(false)} />
      </div>
    );
  }

  return (
    <div className={dv.container}>
      <div className={dv.headerRow}>
        <div className={styles.titleGroup}>
          <h1 className={dv.title}>Remitos</h1>
          <Button variant="ghost" size="sm" onClick={() => setShowShortcuts(true)} title="Atajos de teclado" aria-label="Atajos de teclado">
            <HelpCircle size={16} />
          </Button>
        </div>

        <div className={dv.segmented} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'listado'}
            onClick={() => setActiveTab('listado')}
            className={`${dv.segButton} ${activeTab === 'listado' ? dv.segButtonActive : ''}`}
          >
            Listado
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'balance'}
            onClick={() => setActiveTab('balance')}
            className={`${dv.segButton} ${activeTab === 'balance' ? dv.segButtonActive : ''}`}
          >
            Balance de envases
          </button>
        </div>

        <div className={dv.actionGroup}>
          {currentUser.rol === Rol.ADMINISTRADOR && (
            <Button variant="secondary" size="sm" onClick={() => setShowReassignModal(true)} title="Corrección masiva de asignación">
              <Cog size={15} />
            </Button>
          )}
          <Button onClick={openNewModal}>
            <Plus size={16} /> Nuevo remito <span className={dv.shortcut}>(Alt+N)</span>
          </Button>
        </div>
      </div>

      {activeTab === 'listado' ? (
        <Card>
          <div className={styles.filterGrid}>
            <SearchableSelect label="Cliente" value={clienteFilter} onChange={setClienteFilter} options={filterClienteOptions} />
            <Input
              label="Nro remito"
              placeholder="Ej: 0001-00001234"
              value={remitoNumberFilter}
              onChange={e => setRemitoNumberFilter(e.target.value)}
            />
            <Select
              label="Estado"
              value={paymentStatusFilter}
              onChange={(e) => setPaymentStatusFilter(e.target.value as any)}
              options={[
                { value: 'todos', label: 'Todos' },
                { value: 'pendiente', label: 'Pendientes' },
                { value: 'pagado', label: 'Pagados' },
                { value: 'facturado', label: 'Facturados' },
                { value: 'ajuste', label: 'Carga inicial' },
              ]}
            />
            <label className={styles.switchWrap}>
              <button
                type="button"
                role="switch"
                aria-checked={showVentaCaja}
                onClick={() => setShowVentaCaja(!showVentaCaja)}
                className={`${styles.switch} ${showVentaCaja ? styles.switchActive : ''}`}
              >
                <span className={styles.switchKnob} />
              </button>
              <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Ventas caja</span>
            </label>
            <div className={styles.datePair}>
              <Input type="date" label="Desde" value={dateFilter.from} onChange={(e) => setDateFilter(prev => ({ ...prev, from: e.target.value }))} />
              <Input type="date" label="Hasta" value={dateFilter.to} onChange={(e) => setDateFilter(prev => ({ ...prev, to: e.target.value }))} />
            </div>
          </div>

          <div className={styles.remitoList}>
            {filteredRemitos.map(remito => {
              const isExpanded = expandedRemitoId === remito.id;
              return (
                <div key={remito.id} className={styles.remitoCard}>
                  <div className={styles.remitoRow} onClick={() => setExpandedRemitoId(isExpanded ? null : remito.id)}>
                    <div className={styles.remitoFields}>
                      <div>
                        <p className={styles.fieldLabel}>Fecha</p>
                        <p className={`${styles.fieldValue} ${dv.mono}`}>{new Date(remito.fecha + 'T00:00:00').toLocaleDateString('es-AR')}</p>
                      </div>
                      <div>
                        <p className={styles.fieldLabel}>Cliente</p>
                        <p className={styles.fieldValue}>
                          {remito.clienteId
                            ? (clientesMap.get(remito.clienteId)?.nombre || 'Cliente desconocido')
                            : (remito.vendedorId ? `VENTA CAJA - ${vendedoresMap.get(remito.vendedorId)?.nombre || 'Repartidor'}` : 'Venta de mostrador')}
                          {remito.sucursalId && (
                            <span className={`${dv.badge} ${dv.badgeMuted}`} style={{ marginLeft: 6 }}>
                              {clientesMap.get(remito.clienteId)?.sucursales.find(s => s.id === remito.sucursalId)?.nombre}
                            </span>
                          )}
                        </p>
                      </div>
                      <div>
                        <p className={styles.fieldLabel}>Número</p>
                        <p className={`${styles.fieldValue} ${dv.mono}`}>{remito.puntoVenta.padStart(4, '0')}-{remito.numero.padStart(8, '0')}</p>
                      </div>
                      <div>
                        <p className={styles.fieldLabel}>Estado</p>
                        <PaymentStatusBadge remito={remito} />
                      </div>
                    </div>

                    <div className={dv.actionGroup} onClick={e => e.stopPropagation()}>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={!remito.canBeEdited}
                        aria-label="Editar remito"
                        onClick={() => {
                          setEditingRemito(remito);
                          setIsFormOpen(true);
                        }}
                      >
                        <Pencil size={15} />
                      </Button>
                      {currentUser.rol === Rol.ADMINISTRADOR && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={!remito.canBeDeleted}
                          aria-label="Borrar remito"
                          title={!remito.canBeDeleted ? 'No se puede borrar: tiene pagos o factura asociada' : 'Borrar remito'}
                          onClick={() => setRemitoParaBorrar(remito)}
                        >
                          <Trash2 size={15} style={{ color: 'var(--color-danger)' }} />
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
                  </div>

                  {isExpanded && (
                    <div className={styles.remitoDetails}>
                      <div className={dv.tableWrap} style={{ margin: 0 }}>
                        <table className={dv.table}>
                          <thead>
                            <tr>
                              <th>Producto</th>
                              <th className={dv.center}>Entregados</th>
                              <th className={dv.center}>Retirados</th>
                            </tr>
                          </thead>
                          <tbody>
                            {remito.movimientos.map((m, i) => (
                              <tr key={i}>
                                <td className={dv.primaryCell}>{productosMap.get(m.productoId)?.nombre}</td>
                                <td className={`${dv.center} ${dv.num}`}>{m.entregados}</td>
                                <td className={`${dv.center} ${dv.mutedCell}`}>{m.recibidos}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {remito.observaciones && (
                        <div className={styles.notesBox}>
                          <p className={dv.kpiLabel}>Notas / Observaciones</p>
                          <MarkdownPreview value={remito.observaciones} />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {filteredRemitos.length === 0 && (
              <div className={dv.empty}>No se encontraron remitos con los filtros seleccionados.</div>
            )}
          </div>
        </Card>
      ) : (
        <div className={dv.container}>
          <Card>
            <div className={styles.balanceFilterGrid}>
              <SearchableSelect label="Cliente" value={clienteFilter} onChange={setClienteFilter} options={filterClienteOptions} />
              <div className={styles.datePair}>
                <Input type="date" label="Desde" value={dateFilter.from} onChange={(e) => setDateFilter(prev => ({ ...prev, from: e.target.value }))} />
                <Input type="date" label="Hasta" value={dateFilter.to} onChange={(e) => setDateFilter(prev => ({ ...prev, to: e.target.value }))} />
              </div>
              <Select
                label="Filtro de balance"
                value={balanceFilter}
                onChange={(e) => setBalanceFilter(e.target.value as any)}
                options={[
                  { value: 'todos', label: 'Todos' },
                  { value: 'perdidos', label: 'Solo perdidos' },
                  { value: 'recuperados', label: 'Solo recuperados' },
                  { value: 'ambos', label: 'Perdidos y recuperados' },
                ]}
              />
              <Button
                variant={showRemitosColumn ? 'primary' : 'secondary'}
                onClick={() => setShowRemitosColumn(!showRemitosColumn)}
                title={showRemitosColumn ? 'Ocultar columna remitos' : 'Mostrar columna remitos'}
                aria-label="Alternar columna remitos"
              >
                {showRemitosColumn ? <Eye size={16} /> : <EyeOff size={16} />}
              </Button>
              <div className={dv.actionGroup}>
                <Button variant="secondary" onClick={handleExportPdf} title="Exportar PDF" aria-label="Exportar PDF">
                  <FileDown size={16} />
                </Button>
                <Button variant="secondary" onClick={handleExportCsv} title="Exportar CSV" aria-label="Exportar CSV">
                  <Download size={16} />
                </Button>
              </div>
            </div>

            <div className={styles.stockSummaryGrid}>
              {stockPlantaSummary.map(s => (
                <div key={s.id} className={dv.kpiCard}>
                  <p className={dv.kpiLabel}>{s.nombre}</p>
                  <div className={styles.stockPair}>
                    <div>
                      <div className={dv.kpiValue}>{s.stock}</div>
                      <div className={dv.mutedCell}>
                        Llenos {s.hoyEntregados > 0 && <span style={{ color: 'var(--color-danger)' }}>(-{s.hoyEntregados})</span>}
                      </div>
                    </div>
                    <div className={dv.right}>
                      <div className={dv.kpiValue} style={{ color: 'var(--color-text-muted)' }}>{s.envases}</div>
                      <div className={dv.mutedCell}>
                        {s.hoyRecibidos > 0 && <span style={{ color: 'var(--color-success)' }}>(+{s.hoyRecibidos}) </span>}
                        Vacíos
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className={dv.tableWrap}>
              <table className={dv.table}>
                <thead>
                  <tr>
                    <th>Cliente</th>
                    {showRemitosColumn && <th className={dv.center}>Remitos</th>}
                    <th className={dv.center}>Entregados</th>
                    <th className={dv.center}>Recibidos</th>
                    <th className={dv.center}>Balance neto</th>
                  </tr>
                </thead>
                <tbody>
                  {balanceData.length === 0 ? (
                    <tr>
                      <td colSpan={showRemitosColumn ? 5 : 4} className={dv.empty}>
                        No hay movimientos de envases retornables en este período.
                      </td>
                    </tr>
                  ) : balanceData.map(item => (
                    <tr key={item.clienteId}>
                      <td>
                        <div className={dv.primaryCell}>{item.cliente?.nombre}</div>
                        <div className={dv.mutedCell}>{item.cliente?.sucursales[0]?.direccion}</div>
                      </td>
                      {showRemitosColumn && <td className={`${dv.center} ${dv.mono}`}>{item.remitosCount}</td>}
                      <td className={dv.center}>
                        <div className={styles.stackCol}>
                          {(Object.entries(item.detalles) as [string, { entregados: number; recibidos: number }][]).map(([prodId, d]) => d.entregados > 0 && (
                            <span key={prodId} className={`${dv.badge} ${dv.badgeInfo}`}>
                              {productosMap.get(prodId)?.abreviatura || productosMap.get(prodId)?.nombre}: {d.entregados}
                            </span>
                          ))}
                          {item.entregados === 0 && <span className={dv.mutedCell}>-</span>}
                        </div>
                      </td>
                      <td className={dv.center}>
                        <div className={styles.stackCol}>
                          {(Object.entries(item.detalles) as [string, { entregados: number; recibidos: number }][]).map(([prodId, d]) => d.recibidos > 0 && (
                            <span key={prodId} className={`${dv.badge} ${dv.badgeMuted}`}>
                              {productosMap.get(prodId)?.abreviatura || productosMap.get(prodId)?.nombre}: {d.recibidos}
                            </span>
                          ))}
                          {item.recibidos === 0 && <span className={dv.mutedCell}>-</span>}
                        </div>
                      </td>
                      <td className={dv.center}>
                        <div className={styles.stackCol}>
                          {(Object.entries(item.detalles) as [string, { entregados: number; recibidos: number }][]).map(([prodId, d]) => {
                            const bal = d.entregados - d.recibidos;
                            if (bal === 0) return null;
                            return (
                              <span key={prodId} className={`${dv.badge} ${bal > 0 ? dv.badgeDanger : dv.badgeSuccess}`}>
                                {productosMap.get(prodId)?.abreviatura || productosMap.get(prodId)?.nombre}: {bal > 0 ? `+${bal}` : bal}
                              </span>
                            );
                          })}
                          {item.balance === 0 && <span className={dv.mutedCell}>-</span>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className={dv.container}>
            <h2 className={dv.kpiLabel} style={{ margin: 0 }}>Resumen del período por producto</h2>
            <div className={dv.grid4}>
              {(Object.entries(periodTotalsByProduct) as [string, { entregados: number; recibidos: number; balance: number }][]).map(([prodId, totals]) => (
                <Card key={prodId}>
                  <p className={dv.kpiLabel}>{productosMap.get(prodId)?.nombre || 'N/A'}</p>
                  <div className={styles.stockPair}>
                    <div>
                      <div className={dv.mutedCell}>Entregados</div>
                      <div className={dv.kpiValue}>{totals.entregados}</div>
                    </div>
                    <div className={dv.right}>
                      <div className={dv.mutedCell}>Recibidos</div>
                      <div className={dv.kpiValue} style={{ color: 'var(--color-text-muted)' }}>{totals.recibidos}</div>
                    </div>
                  </div>
                  <div className={styles.stockPair} style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--color-border)' }}>
                    <span className={dv.mutedCell}>Balance neto</span>
                    <strong className={totals.balance > 0 ? dv.numDanger : totals.balance < 0 ? dv.numSuccess : dv.mutedCell}>
                      {totals.balance > 0 ? `+${totals.balance}` : totals.balance}
                    </strong>
                  </div>
                </Card>
              ))}
              {Object.keys(periodTotalsByProduct).length === 0 && (
                <div className={dv.empty}>No hay datos para el período seleccionado.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {remitoParaBorrar && (
        <Modal isOpen={!!remitoParaBorrar} onClose={() => setRemitoParaBorrar(null)}>
          <div className={styles.deleteDialog}>
            <div className={styles.deleteIcon}>
              <Trash2 size={24} />
            </div>
            <h2 className={dv.title}>¿Borrar remito?</h2>
            <p className={dv.subtitle}>
              Se eliminará el remito <strong>{remitoParaBorrar.puntoVenta}-{remitoParaBorrar.numero}</strong>. Esta acción revertirá el stock y saldo del cliente.
            </p>
            <div className={dv.actionGroup}>
              <Button variant="secondary" onClick={() => setRemitoParaBorrar(null)}>Cancelar</Button>
              <Button variant="danger" onClick={handleDeleteConfirm}>Sí, eliminar</Button>
            </div>
          </div>
        </Modal>
      )}

      <ShortcutsHelp isOpen={showShortcuts} onClose={() => setShowShortcuts(false)} />
      <ReassignModal
        isOpen={showReassignModal}
        onClose={() => setShowReassignModal(false)}
        vendedores={vendedores}
        remitos={remitos}
        onReassign={handleReassign}
      />
    </div>
  );
};

export default RemitosView;
