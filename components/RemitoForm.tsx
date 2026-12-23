import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  Remito,
  Cliente,
  Usuario,
  MetodoPago,
  Producto,
  Movimiento,
  PagoDetalle,
  RegistroPago,
  Rol,
  EstadoCliente,
  TipoTelefono,
  Recambio,
  CausaRecambio,
  EstadoProducto,
  Factura,
  TipoVendedor,
} from '../types';
import SearchableSelect from './SearchableSelect';
import { Button, Input, Select } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';
import styles from './RemitoForm.module.css';
import { formatCurrency } from '../src/shared/utils';
import { useNotification } from '../context/NotificationContext';
import QuickClientModal from './QuickClientModal';
import { getPendingFacturas, FacturaPendiente } from '../utils/invoiceUtils';
import { calculateRemitoTotal, shouldShowPaymentSection, calculateStockAtentivo } from '../utils/salesUtils';
import MarkdownEditor from './ui/MarkdownEditor';

interface RemitoFormProps {
  remito: Partial<Remito> & { pagos?: PagoDetalle[] };
  clientes: Cliente[];
  vendedores: Usuario[];
  productos: Producto[];
  currentUser: Usuario;
  onSave: (remito: (Omit<Remito, 'id' | 'pagoIds'> | Remito) & { pagos?: PagoDetalle[] }) => Promise<void>;
  onAddCliente: (cliente: Omit<Cliente, 'id' | 'estado'>) => Promise<string>;
  onClose: () => void;
  remitos: Remito[];
  registrosPago: RegistroPago[];
  causasRecambio: CausaRecambio[];
  isReadOnly?: boolean;
  facturas?: any[];
  onAddPagoToFactura?: (facturaId: string, fecha: string, pagos: PagoDetalle[]) => Promise<void>;
  onVendedorChange?: (vendedorId: string) => void;
}

const RemitoForm: React.FC<RemitoFormProps> = ({
  remito,
  clientes,
  vendedores,
  productos,
  currentUser,
  onSave,
  onAddCliente,
  onClose,
  remitos,
  registrosPago,
  causasRecambio,
  isReadOnly = false,
  facturas = [],
  onAddPagoToFactura,
  onVendedorChange,
}) => {
  const [formData, setFormData] = useState<Partial<Remito> & { pagos?: PagoDetalle[] }>(() => ({
    ...remito,
    pagos: remito.pagos || [],
  }));
  const [isCtaCte, setIsCtaCte] = useState(false);
  const [deudaPendiente, setDeudaPendiente] = useState(0);
  const [pendingFacturas, setPendingFacturas] = useState<FacturaPendiente[]>([]);
  const [facturaPagos, setFacturaPagos] = useState<Record<string, PagoDetalle[]>>({});
  const [isSaving, setIsSaving] = useState(false);
  const isSavingRef = React.useRef(false);
  const [isQuickClientOpen, setIsQuickClientOpen] = useState(false);
  const [clientStock, setClientStock] = useState<Record<string, number>>({});
  const [showRecambios, setShowRecambios] = useState(!!(remito.recambios && remito.recambios.length > 0));
  const [showPrices, setShowPrices] = useState(false);
  const { showNotification } = useNotification();

  const isNew = !remito.id;
  const isAdmin = currentUser.rol === Rol.ADMINISTRADOR;

  const clienteSucursales = useMemo(() => {
    if (!formData.clienteId) return [];
    const cliente = clientes.find(c => c.id === formData.clienteId);
    return [...(cliente?.sucursales || [])].sort((a, b) => a.nombre.localeCompare(b.nombre));
  }, [formData.clienteId, clientes]);

  const subjectOptions = useMemo(() => {
    const clients = clientes
      .filter(c => c.estado === EstadoCliente.ACTIVO || c.id === formData.clienteId)
      .map(c => ({
        value: `client_${c.id}`,
        label: `CLIENTE: ${c.nombre}`,
        originalId: c.id,
        type: 'client',
        searchTerms: [
          c.direccionFiscal,
          ...(c.sucursales || []).map(s => s.direccion),
          ...(c.telefonos || []).map(t => t.numero),
        ].filter(Boolean).join(' '),
      }));

    const externals = vendedores
      .filter(v => v.tipo === TipoVendedor.EXTERNO)
      .map(v => ({ value: `vendor_${v.id}`, label: `VENDEDOR: ${v.nombre}`, originalId: v.id, type: 'vendor' }));

    return [...clients, ...externals];
  }, [clientes, vendedores, formData.clienteId]);

  const selectedSubjectValue = useMemo(() => {
    if (formData.clienteId) return `client_${formData.clienteId}`;
    if (formData.vendedorId && !formData.clienteId && formData.esVentaMostrador) return `vendor_${formData.vendedorId}`;
    return '';
  }, [formData.clienteId, formData.vendedorId, formData.esVentaMostrador]);

  const handleSubjectChange = (val: string) => {
    const option = subjectOptions.find(o => o.value === val);
    if (!option) {
      setFormData(prev => ({ ...prev, clienteId: '', sucursalId: '' }));
      return;
    }

    if (option.type === 'client') {
      const cliente = clientes.find(c => c.id === option.originalId);
      const sucs = cliente?.sucursales || [];
      setFormData(prev => ({ ...prev, clienteId: option.originalId, sucursalId: sucs.length === 1 ? sucs[0].id : '' }));
    } else {
      setFormData(prev => ({ ...prev, clienteId: '', vendedorId: option.originalId, sucursalId: '' }));
      onVendedorChange?.(option.originalId);
    }
  };

  const productosOptions = useMemo(() =>
    productos
      .filter(p => p.estado !== EstadoProducto.INACTIVO || p.id === formData.movimientos?.[0]?.productoId)
      .map(p => ({ value: p.id, label: p.nombre })),
    [productos, formData.movimientos]
  );

  const productosMap = useMemo(() => new Map(productos.map(p => [p.id, p])), [productos]);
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

  const getRemitoTotal = useCallback(
    (r: Remito | Partial<Remito>) => calculateRemitoTotal(r, clientes, vendedores, productosMap),
    [clientes, vendedores, productosMap]
  );

  useEffect(() => {
    const initialPagos = remito.id
      ? (pagosMap.get(remito.id) || []).map(p => ({ monto: p.monto, metodo: p.metodo }))
      : (remito.pagos || []);
    setFormData(prev => ({ ...prev, pagos: initialPagos }));
  }, [remito.id, remito.pagos, pagosMap]);

  useEffect(() => {
    if (isNew && formData.puntoVenta && !formData.numero) {
      const remitosMismoPto = remitos.filter(r => r.puntoVenta === formData.puntoVenta);
      const usedNumbers = new Set<number>(remitosMismoPto.map(r => parseInt(r.numero) || 0));
      let nextNum = usedNumbers.size > 0 ? Math.max(...Array.from(usedNumbers)) + 1 : 1;
      while (usedNumbers.has(nextNum)) nextNum++;
      setFormData(prev => ({ ...prev, numero: nextNum.toString() }));
    }
  }, [formData.puntoVenta, isNew, remitos, formData.numero]);

  useEffect(() => {
    if (formData.clienteId) {
      const cliente = clientes.find(c => c.id === formData.clienteId);
      const tieneCtaCte = cliente?.tieneCuentaCorriente || false;
      setIsCtaCte(tieneCtaCte);
      if (!tieneCtaCte) {
        const remitosDelCliente = remitos.filter(r => r.clienteId === formData.clienteId && r.id !== formData.id && !r.esAjuste);
        const pagosDelCliente = registrosPago.filter(p => p.clienteId === formData.clienteId && p.origen.id !== formData.id);
        const totalRemitos = remitosDelCliente.reduce((sum, r) => sum + getRemitoTotal(r), 0);
        const totalPagos = pagosDelCliente.reduce((sum, p) => sum + p.monto, 0);
        setDeudaPendiente(Math.max(0, totalRemitos - totalPagos));
        setPendingFacturas([]);
      } else {
        setDeudaPendiente(0);
        setPendingFacturas(getPendingFacturas(formData.clienteId, facturas as Factura[], registrosPago));
      }

      const stock = calculateStockAtentivo(formData.clienteId, true, formData.sucursalId, remitos, productosMap);
      setClientStock(stock);

      if (isNew && formData.movimientos?.length === 1 && formData.movimientos[0].productoId === '') {
        const prodsWithStock = Object.entries(stock)
          .filter(([, cant]) => (cant as number) !== 0)
          .map(([prodId]) => ({ productoId: prodId, entregados: 0, recibidos: 0 }));
        if (prodsWithStock.length > 0) setFormData(prev => ({ ...prev, movimientos: prodsWithStock }));
      }
    } else if (formData.vendedorId && !formData.clienteId) {
      setIsCtaCte(true);
      setDeudaPendiente(0);
      const stock = calculateStockAtentivo(formData.vendedorId, false, undefined, remitos, productosMap);
      setClientStock(stock);
      setPendingFacturas([]);

      if (isNew && formData.movimientos?.length === 1 && formData.movimientos[0].productoId === '') {
        const prodsWithStock = Object.entries(stock)
          .filter(([, cant]) => (cant as number) !== 0)
          .map(([prodId]) => ({ productoId: prodId, entregados: 0, recibidos: 0 }));
        if (prodsWithStock.length > 0) setFormData(prev => ({ ...prev, movimientos: prodsWithStock }));
      }
    } else {
      setIsCtaCte(false);
      setDeudaPendiente(0);
      setClientStock({});
    }
  }, [formData.clienteId, formData.vendedorId, formData.sucursalId, clientes, remitos, getRemitoTotal, registrosPago, formData.id, productosMap, isNew, facturas]);

  const totalRemito = useMemo(() => getRemitoTotal(formData), [formData, getRemitoTotal]);

  const prevPagosLength = React.useRef(formData.pagos?.length || 0);
  useEffect(() => {
    const currentLength = formData.pagos?.length || 0;
    if (currentLength > prevPagosLength.current && !isReadOnly) {
      const lastIndex = currentLength - 1;
      setTimeout(() => {
        const input = document.getElementById(`pago-monto-${lastIndex}`);
        if (input) {
          input.focus();
          if (input instanceof HTMLInputElement) input.select();
        }
      }, 50);
    }
    prevPagosLength.current = currentLength;
  }, [formData.pagos?.length, isReadOnly]);

  useEffect(() => {
    if (isReadOnly || window.innerWidth < 1024) return;
    const timer = setTimeout(() => document.getElementById('client-select')?.focus(), 300);
    return () => clearTimeout(timer);
  }, [isReadOnly]);

  const movimientosRef = React.useRef(formData.movimientos);
  movimientosRef.current = formData.movimientos;

  useEffect(() => {
    if (isReadOnly || window.innerWidth < 1024 || !formData.clienteId) return;
    const needsBranch = clienteSucursales.length > 1;
    const hasBranch = !!formData.sucursalId;
    if (needsBranch && !hasBranch) {
      const timer = setTimeout(() => document.getElementById('sucursal-select')?.focus(), 100);
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(() => {
      const hasAutoProduct = !!movimientosRef.current?.[0]?.productoId;
      if (hasAutoProduct) {
        const input = document.getElementById('entregados-input-0');
        if (input) {
          input.focus();
          if (input instanceof HTMLInputElement) input.select();
        }
      } else {
        document.getElementById('producto-select-0')?.focus();
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [formData.clienteId, formData.sucursalId, clienteSucursales.length, isReadOnly]);

  const currentAddress = useMemo(() => {
    if (!formData.clienteId) return null;
    const cliente = clientes.find(c => c.id === formData.clienteId);
    if (!cliente) return null;
    if (formData.sucursalId) return cliente.sucursales.find(s => s.id === formData.sucursalId)?.direccion || null;
    if (cliente.sucursales.length === 1) return cliente.sucursales[0].direccion;
    if (cliente.sucursales.length > 1) return '(Seleccione sucursal para ver dirección)';
    return null;
  }, [formData.clienteId, formData.sucursalId, clientes]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    if ((name === 'puntoVenta' || name === 'numero') && value !== '' && !/^\d*$/.test(value)) return;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleMovimientoChange = (index: number, field: keyof Movimiento, value: string) => {
    const newMovimientos = [...(formData.movimientos || [])];
    newMovimientos[index] = { ...newMovimientos[index], [field]: value === '' ? 0 : Number(value) };
    setFormData(prev => ({ ...prev, movimientos: newMovimientos }));
  };

  const handleProductoChange = (index: number, productoId: string) => {
    const newMovimientos = [...(formData.movimientos || [])];
    const producto = productosMap.get(productoId);
    let precio = producto?.precio || 0;
    if (formData.clienteId) {
      const cliente = clientes.find(c => c.id === formData.clienteId);
      const espec = cliente?.preciosEspeciales?.find(p => p.productoId === productoId);
      if (espec) precio = espec.precio;
    } else if (formData.vendedorId) {
      const vendedor = vendedores.find(v => v.id === formData.vendedorId);
      if (vendedor) {
        const espec = vendedor.preciosEspeciales?.find(p => p.productoId === productoId);
        if (espec) precio = espec.precio;
        else if (vendedor.tipo === TipoVendedor.EXTERNO) precio = producto?.precioReventa || producto?.precio || 0;
      }
    }
    newMovimientos[index] = { ...newMovimientos[index], productoId, precioUnitario: precio };
    setFormData(prev => ({ ...prev, movimientos: newMovimientos }));

    if (!isReadOnly) {
      setTimeout(() => {
        const input = document.getElementById(`entregados-input-${index}`);
        if (input) {
          input.focus();
          if (input instanceof HTMLInputElement) input.select();
        }
      }, 50);
    }
  };

  const addMovimiento = useCallback(() => {
    setFormData(prev => {
      const newLength = (prev.movimientos || []).length;
      if (!isReadOnly) setTimeout(() => document.getElementById(`producto-select-${newLength}`)?.focus(), 50);
      return { ...prev, movimientos: [...(prev.movimientos || []), { productoId: '', entregados: 0, recibidos: 0 }] };
    });
  }, [isReadOnly]);

  const addRecambio = useCallback(() => {
    setFormData(prev => ({ ...prev, recambios: [...(prev.recambios || []), { productoId: '', cantidad: 0, causaId: '' }] }));
  }, []);

  const removeRecambio = (index: number) => {
    setFormData(prev => ({ ...prev, recambios: (prev.recambios || []).filter((_, i) => i !== index) }));
  };

  const handleRecambioChange = (index: number, field: keyof Recambio, value: any) => {
    setFormData(prev => {
      const newRecambios = [...(prev.recambios || [])];
      newRecambios[index] = { ...newRecambios[index], [field]: field === 'cantidad' ? parseInt(value) || 0 : value };
      return { ...prev, recambios: newRecambios };
    });
  };

  const removeMovimiento = (index: number) => setFormData(prev => ({ ...prev, movimientos: prev.movimientos?.filter((_, i) => i !== index) }));

  const handlePagoChange = (index: number, field: keyof PagoDetalle, value: string | MetodoPago) => {
    const newPagos = [...(formData.pagos || [])];
    newPagos[index] = { ...newPagos[index], [field]: field === 'monto' ? (value === '' ? 0 : Number(value)) : value };
    setFormData(prev => ({ ...prev, pagos: newPagos }));
  };

  const addPago = useCallback(() => {
    const pagado = (formData.pagos || []).reduce((sum, p) => sum + p.monto, 0);
    setFormData(prev => ({ ...prev, pagos: [...(prev.pagos || []), { monto: Math.max(0, totalRemito - pagado), metodo: MetodoPago.EFECTIVO }] }));
  }, [formData.pagos, totalRemito]);

  const removePago = (index: number) => setFormData(prev => ({ ...prev, pagos: prev.pagos?.filter((_, i) => i !== index) }));

  const handleFacturaPagoChange = (facturaId: string, index: number, field: keyof PagoDetalle, value: string | MetodoPago) => {
    setFacturaPagos(prev => {
      const newPagos = { ...prev };
      if (!newPagos[facturaId]) newPagos[facturaId] = [];
      newPagos[facturaId][index] = { ...newPagos[facturaId][index], [field]: field === 'monto' ? (value === '' ? 0 : Number(value)) : value };
      return newPagos;
    });
  };

  const addFacturaPago = (facturaId: string, maxMonto: number) => {
    setFacturaPagos(prev => {
      const newPagos = { ...prev };
      if (!newPagos[facturaId]) newPagos[facturaId] = [];
      const pagado = newPagos[facturaId].reduce((sum, p) => sum + p.monto, 0);
      newPagos[facturaId].push({ monto: Math.max(0, maxMonto - pagado), metodo: MetodoPago.EFECTIVO });
      return newPagos;
    });
  };

  const removeFacturaPago = (facturaId: string, index: number) => {
    setFacturaPagos(prev => {
      const newPagos = { ...prev };
      if (newPagos[facturaId]) newPagos[facturaId] = newPagos[facturaId].filter((_, i) => i !== index);
      return newPagos;
    });
  };

  const handleSaveQuickClient = async (data: any) => {
    try {
      const id = await onAddCliente({
        nombre: data.nombre,
        sucursales: [{ id: 'main', nombre: 'Casa Central', direccion: data.direccion, lat: data.lat, lng: data.lng, diasReparto: [] }],
        telefonos: data.telefono ? [{ tipo: TipoTelefono.CEL, numero: data.telefono }] : [],
      });
      setFormData(prev => ({ ...prev, clienteId: id, sucursalId: 'main' }));
      showNotification('Cliente creado.', 'success');
    } catch {
      showNotification('Error.', 'error');
    }
  };

  const handleSubmit = useCallback(async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSavingRef.current || isReadOnly) return;

    const isVentaDirecta = formData.esVentaMostrador || (formData.vendedorId && !formData.clienteId);
    const isPurePayment = formData.pagos && formData.pagos.length > 0 && (!formData.movimientos || formData.movimientos.length === 0);

    if ((!isVentaDirecta && !formData.clienteId) || !formData.vendedorId || (!formData.movimientos?.length && !isPurePayment)) {
      return showNotification('Datos incompletos. Seleccione un cliente o vendedor y productos (o un pago).', 'error');
    }

    const puntoVentaLimpio = parseInt(formData.puntoVenta || '0').toString();
    const numeroLimpio = parseInt(formData.numero || '0').toString();

    const remitoFinal = {
      ...formData,
      puntoVenta: puntoVentaLimpio,
      numero: numeroLimpio,
      movimientos: formData.movimientos?.map(mov => {
        const producto = productosMap.get(mov.productoId);
        return { ...mov, precioUnitario: mov.precioUnitario ?? producto?.precio ?? 0 };
      }),
    };

    const pvActual = parseInt(puntoVentaLimpio);
    const numActual = parseInt(numeroLimpio);
    const remitoExistente = remitos.find(r => !(formData.id && r.id === formData.id) && parseInt(r.puntoVenta) === pvActual && parseInt(r.numero) === numActual);

    if (remitoExistente) {
      const clienteExistente = clientes.find(c => c.id === remitoExistente.clienteId);
      const sucursalExistente = clienteExistente?.sucursales.find(s => s.id === remitoExistente.sucursalId);
      showNotification(`¡Error! El remito ${puntoVentaLimpio}-${numeroLimpio} ya fue cargado a: ${clienteExistente ? clienteExistente.nombre : 'Cliente Desconocido'} (${sucursalExistente ? sucursalExistente.nombre : 'Casa Central'}).`, 'error');
      return;
    }

    isSavingRef.current = true;
    setIsSaving(true);
    try {
      await onSave(remitoFinal as Remito & { pagos: PagoDetalle[] });
      if (onAddPagoToFactura && Object.keys(facturaPagos).length > 0) {
        for (const facturaId of Object.keys(facturaPagos)) {
          const pagos = facturaPagos[facturaId];
          if (pagos && pagos.length > 0) {
            await onAddPagoToFactura(facturaId, formData.fecha || new Date().toISOString(), pagos);
          }
        }
      }
    } catch (error) {
      console.error('Error saving remito:', error);
      showNotification('Error al guardar el remito', 'error');
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  }, [formData, isReadOnly, onSave, showNotification, remitos, onAddPagoToFactura, facturaPagos, clientes, productosMap]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isReadOnly) return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      } else if (e.altKey && (e.key === 'i' || e.key === 'I' || e.key === 'm' || e.key === 'M')) {
        e.preventDefault();
        addMovimiento();
      } else if (e.altKey && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        if (shouldShowPaymentSection(isCtaCte, !!formData.esVentaMostrador, formData.pagos?.length || 0, !!formData.esAjuste)) {
          addPago();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isReadOnly, addMovimiento, addPago, handleSubmit, isCtaCte, formData]);

  return (
    <>
      <form onSubmit={handleSubmit} className={dv.form}>
        <div className={styles.headerCard}>
          <h2 className={styles.heading}>
            {formData.esVentaMostrador ? 'Mostrador' : `${remito.id ? (isReadOnly ? 'Ver' : 'Editar') : 'Nuevo'} Remito`}
            {formData.esAjuste ? ' (Ajuste)' : ''}
          </h2>
          <div className={styles.headerGrid}>
            <Input
              label="Fecha de emisión"
              type="date"
              name="fecha"
              value={formData.fecha || ''}
              onChange={handleChange}
              required
              disabled={!isAdmin || isReadOnly}
            />
            {!formData.esVentaMostrador && (
              <>
                <Input label="Punto de venta" type="number" name="puntoVenta" value={formData.puntoVenta || ''} onChange={handleChange} required disabled={isReadOnly} />
                <Input label="Número de remito" type="number" name="numero" value={formData.numero || ''} onChange={handleChange} required disabled={isReadOnly} />
              </>
            )}
            {isAdmin && !isReadOnly && (
              <SearchableSelect
                label="Vendedor asignado"
                placeholder="Vendedor"
                options={vendedores.map(v => ({ value: v.id, label: v.nombre }))}
                value={formData.vendedorId || ''}
                onChange={v => {
                  setFormData(prev => ({ ...prev, vendedorId: v }));
                  onVendedorChange?.(v);
                }}
              />
            )}
          </div>
        </div>

        {deudaPendiente > 0 && (
          <div className={`${dv.banner} ${dv.bannerWarning}`}>
            <strong>Deuda pendiente: {formatCurrency(deudaPendiente)}</strong>
          </div>
        )}

        <div className={styles.subjectGrid}>
          <div>
            <div className={styles.labelRow}>
              <span className={styles.microLabel}>
                {formData.esVentaMostrador ? 'Comprador / Responsable' : 'Cliente'}
              </span>
              {!isReadOnly && !formData.esVentaMostrador && (
                <button type="button" className={styles.linkBtn} onClick={() => setIsQuickClientOpen(true)}>
                  + Nuevo
                </button>
              )}
            </div>
            <SearchableSelect
              id="client-select"
              placeholder={formData.esVentaMostrador ? 'Seleccionar cliente o vendedor externo...' : 'Seleccionar cliente...'}
              options={subjectOptions}
              value={selectedSubjectValue}
              onChange={handleSubjectChange}
              disabled={isReadOnly}
              autoFocus={!isReadOnly && !formData.clienteId && !formData.vendedorId && window.innerWidth < 1024}
            />
            {Object.keys(clientStock).length > 0 && (
              <div className={styles.chips}>
                {Object.entries(clientStock).map(([prodId, cant]) => {
                  const cantidad = cant as number;
                  if (cantidad === 0) return null;
                  return (
                    <span key={prodId} className={`${dv.badge} ${cantidad > 0 ? dv.badgeInfo : dv.badgeDanger}`}>
                      {productosMap.get(prodId)?.nombre}: {cantidad}
                    </span>
                  );
                })}
              </div>
            )}
            {currentAddress && <p className={styles.address}><strong>Dirección:</strong> {currentAddress}</p>}
          </div>

          <Select
            id="sucursal-select"
            label="Sucursal"
            name="sucursalId"
            value={formData.sucursalId || ''}
            onChange={handleChange}
            options={clienteSucursales.map(s => ({ value: s.id, label: s.nombre }))}
            disabled={isReadOnly || clienteSucursales.length <= 1}
            required
          />
        </div>

        <fieldset className={styles.fieldset}>
          <div className={styles.sectionHead}>
            <span className={styles.microLabel}>Movimientos / Productos</span>
            {!isReadOnly && (
              <Button variant="ghost" size="sm" onClick={() => setShowPrices(!showPrices)}>
                {showPrices ? 'Ocultar precios' : 'Ver precios'}
              </Button>
            )}
          </div>

          <div className={`${styles.movHeader} ${!showPrices ? styles.movHeaderNoPrice : ''}`}>
            <span>Producto</span>
            <span>Entrega</span>
            <span>Recibe</span>
            {showPrices && <span>Precio</span>}
            <span />
          </div>

          {(formData.movimientos || []).map((mov, index) => (
            <div key={index} className={`${styles.movRow} ${!showPrices ? styles.movRowNoPrice : ''}`}>
              <div className={styles.movProd}>
                <span className={styles.mobileLabel}>Producto</span>
                <SearchableSelect
                  id={`producto-select-${index}`}
                  options={productosOptions}
                  value={mov.productoId}
                  onChange={(v) => handleProductoChange(index, v)}
                  disabled={isReadOnly}
                />
              </div>
              <div>
                <span className={styles.mobileLabel}>Entrega</span>
                <Input
                  id={`entregados-input-${index}`}
                  aria-label="Entrega"
                  type="number"
                  value={mov.entregados}
                  onChange={(e) => handleMovimientoChange(index, 'entregados', e.target.value)}
                  required
                  disabled={isReadOnly}
                />
              </div>
              <div>
                <span className={styles.mobileLabel}>Recibe</span>
                <Input
                  aria-label="Recibe"
                  type="number"
                  value={mov.recibidos}
                  onChange={(e) => handleMovimientoChange(index, 'recibidos', e.target.value)}
                  required
                  disabled={isReadOnly}
                />
              </div>
              {showPrices && (
                <div>
                  <span className={styles.mobileLabel}>Precio</span>
                  <Input
                    aria-label="Precio"
                    type="number"
                    value={mov.precioUnitario ?? 0}
                    onChange={(e) => handleMovimientoChange(index, 'precioUnitario', e.target.value)}
                    required
                    disabled={isReadOnly}
                  />
                </div>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => removeMovimiento(index)}
                disabled={isReadOnly}
                aria-label="Quitar producto"
              >
                <Trash2 size={15} style={{ color: 'var(--color-danger)' }} />
              </Button>
            </div>
          ))}

          {!isReadOnly && (
            <Button variant="secondary" size="sm" onClick={addMovimiento}>
              <Plus size={14} /> Agregar ítem <span className={dv.shortcut}>(Alt+M / Alt+I)</span>
            </Button>
          )}
        </fieldset>

        <fieldset className={styles.fieldset}>
          <div className={styles.sectionHead}>
            <span className={styles.microLabel}>Recambios (sin cargo)</span>
            {!showRecambios && !isReadOnly && (
              <Button variant="ghost" size="sm" onClick={() => setShowRecambios(true)}>
                <Plus size={14} /> Agregar recambio
              </Button>
            )}
          </div>

          {showRecambios && (
            <>
              {(formData.recambios || []).map((rec, index) => (
                <div key={index} className={styles.recRow}>
                  <SearchableSelect
                    options={productosOptions}
                    value={rec.productoId}
                    onChange={(v) => handleRecambioChange(index, 'productoId', v)}
                    disabled={isReadOnly}
                  />
                  <Input
                    label="Cant."
                    type="number"
                    value={rec.cantidad}
                    onChange={(e) => handleRecambioChange(index, 'cantidad', e.target.value)}
                    required
                    disabled={isReadOnly}
                  />
                  <Select
                    label="Causa"
                    value={rec.causaId}
                    onChange={(e) => handleRecambioChange(index, 'causaId', e.target.value)}
                    options={causasRecambio.map(c => ({ value: c.id, label: c.nombre }))}
                    disabled={isReadOnly}
                  />
                  <Button variant="danger" size="sm" onClick={() => removeRecambio(index)} disabled={isReadOnly} aria-label="Eliminar recambio">
                    <Trash2 size={14} />
                  </Button>
                </div>
              ))}
              {!isReadOnly && (
                <Button variant="secondary" size="sm" onClick={addRecambio}>
                  <Plus size={14} /> Nuevo recambio
                </Button>
              )}
            </>
          )}
        </fieldset>

        {shouldShowPaymentSection(isCtaCte, !!formData.esVentaMostrador, formData.pagos?.length || 0, !!formData.esAjuste) && (
          <fieldset className={styles.fieldset}>
            <span className={styles.microLabel}>Información de cobro</span>
            <div className={styles.payBox}>
              {(formData.pagos || []).map((pago, index) => (
                <div key={index} className={styles.payRow}>
                  <Input
                    id={`pago-monto-${index}`}
                    label={index === 0 ? 'Monto pagado' : undefined}
                    type="number"
                    value={pago.monto}
                    onChange={(e) => handlePagoChange(index, 'monto', e.target.value)}
                    step="0.01"
                    disabled={isReadOnly}
                  />
                  <Select
                    label={index === 0 ? 'Método' : undefined}
                    value={pago.metodo}
                    onChange={(e) => handlePagoChange(index, 'metodo', e.target.value as MetodoPago)}
                    options={Object.values(MetodoPago).map(m => ({ value: m, label: m }))}
                    disabled={isReadOnly}
                  />
                  <Button variant="danger" size="sm" onClick={() => removePago(index)} disabled={isReadOnly} aria-label="Eliminar pago">
                    <Trash2 size={14} />
                  </Button>
                </div>
              ))}
              {!isReadOnly && (
                <Button variant="secondary" size="sm" onClick={addPago}>
                  <Plus size={14} /> Agregar pago <span className={dv.shortcut}>(Alt+P)</span>
                </Button>
              )}
            </div>
          </fieldset>
        )}

        {isCtaCte && pendingFacturas.length > 0 && !formData.esAjuste && (
          <fieldset className={styles.fieldset}>
            <span className={styles.microLabel}>Pago de facturas pendientes</span>
            {pendingFacturas.map(factura => {
              const pagosFactura = facturaPagos[factura.id] || [];
              const totalPagadoFactura = pagosFactura.reduce((sum, p) => sum + p.monto, 0);
              const saldoRestante = factura.saldoPendiente - totalPagadoFactura;

              return (
                <div key={factura.id} className={styles.payBox}>
                  <div className={styles.sectionHead}>
                    <div>
                      <div className={dv.primaryCell}>
                        Factura #{(factura as any).puntoVenta !== undefined && (factura as any).numeroComprobante !== undefined
                          ? `${(factura as any).puntoVenta.toString().padStart(4, '0')}-${(factura as any).numeroComprobante.toString().padStart(8, '0')}`
                          : (factura as any).numero || 'S/N'}
                      </div>
                      <div className={dv.mutedCell}>{factura.fecha}</div>
                    </div>
                    <div className={dv.right}>
                      <div className={dv.mutedCell}>Saldo pendiente</div>
                      <div className={dv.num}>{formatCurrency(factura.saldoPendiente)}</div>
                    </div>
                  </div>
                  {pagosFactura.map((pago, index) => (
                    <div key={index} className={styles.payRow}>
                      <Input
                        label={index === 0 ? 'Monto a pagar' : undefined}
                        type="number"
                        value={pago.monto}
                        onChange={(e) => handleFacturaPagoChange(factura.id, index, 'monto', e.target.value)}
                        step="0.01"
                        disabled={isReadOnly}
                      />
                      <Select
                        label={index === 0 ? 'Método' : undefined}
                        value={pago.metodo}
                        onChange={(e) => handleFacturaPagoChange(factura.id, index, 'metodo', e.target.value as MetodoPago)}
                        options={Object.values(MetodoPago).map(m => ({ value: m, label: m }))}
                        disabled={isReadOnly}
                      />
                      <Button variant="danger" size="sm" onClick={() => removeFacturaPago(factura.id, index)} disabled={isReadOnly} aria-label="Eliminar pago factura">
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  ))}
                  {!isReadOnly && saldoRestante > 0 && (
                    <Button variant="secondary" size="sm" onClick={() => addFacturaPago(factura.id, saldoRestante)}>
                      <Plus size={14} /> Agregar pago a factura
                    </Button>
                  )}
                </div>
              );
            })}
          </fieldset>
        )}

        <div className={styles.totalBox}>
          <div>
            <p className={styles.totalLabel}>Total del remito</p>
            <p className={styles.totalValue}>{formatCurrency(totalRemito)}</p>
          </div>
        </div>

        <MarkdownEditor
          value={formData.observaciones || ''}
          onChange={(val) => setFormData(prev => ({ ...prev, observaciones: val }))}
          placeholder="Ej: Cliente solicitó entregar después de las 10hs..."
        />

        <div className={dv.formFooter}>
          <Button variant="secondary" onClick={onClose}>{isReadOnly ? 'Cerrar' : 'Cancelar'}</Button>
          {!isReadOnly && (
            <Button variant="primary" type="submit" disabled={isSaving}>
              {isSaving ? 'Guardando...' : 'Guardar remito'} <span className={dv.shortcut}>(Ctrl+Enter)</span>
            </Button>
          )}
        </div>
      </form>
      <QuickClientModal isOpen={isQuickClientOpen} onClose={() => setIsQuickClientOpen(false)} onSave={handleSaveQuickClient} />
    </>
  );
};

export default RemitoForm;
