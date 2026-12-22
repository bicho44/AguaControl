import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ClipboardList,
  Loader2,
  MapPin,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Cliente,
  Sucursal,
  Remito,
  Producto,
  TipoFacturacion,
  TipoTelefono,
  Contrato,
  EstadoContrato,
  Servicio,
  EstadoCliente,
  EstadoProducto,
  DiaSemana,
  RegistroPago,
  Rol,
  PrecioEspecial,
  TipoVendedor,
  Usuario,
} from '../types';
import Modal from '../components/Modal';
import { useNotification } from '../context/NotificationContext';
import SearchableSelect from '../components/SearchableSelect';
import { AccountStatement } from '../components/AccountStatement';
import MapPickerModal from '../components/MapPickerModal';
import { useAuth } from '../context/AuthContext';
import { Button, Card, Input, Select } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';
import styles from './ClientesView.module.css';
import { formatCurrency } from '../src/shared/utils';
import ContratoForm from '../components/ContratoForm';
import { fetchDatosPadron } from '../services/afip';
import { useDataStore } from '../hooks/useDataStore';
import { getLocalDateString } from '../utils/dateUtils';

interface ClientesViewProps {
  clientes: Cliente[];
  remitos: Remito[];
  productos: Producto[];
  contratos: Contrato[];
  servicios: Servicio[];
  registrosPago: RegistroPago[];
  usuarios: Usuario[];
  addCliente: (cliente: Omit<Cliente, 'id' | 'estado'> & { stockInicial?: any[]; contratosIniciales?: any[] }) => void;
  updateCliente: (cliente: Cliente & { stockInicial?: any[]; contratosIniciales?: any[] }) => void;
  deleteCliente: (clienteId: string) => void;
  reactivarCliente: (clienteId: string) => void;
  deleteContrato?: (contratoId: string) => void;
  addContrato?: (contrato: Omit<Contrato, 'id'>) => void;
  updateContrato?: (contrato: Contrato) => void;
}

const unformatCuit = (value: string = '') => value.replace(/\D/g, '');

const ClienteForm: React.FC<{
  cliente: Partial<Cliente>;
  productos: Producto[];
  servicios: Servicio[];
  contratos: Contrato[];
  clientes: Cliente[];
  remitos: Remito[];
  usuarios: Usuario[];
  onSave: (data: {
    cliente: (Omit<Cliente, 'id' | 'estado'> | Cliente) & { stockInicial?: any[]; contratosIniciales?: any[] };
    contratosAEliminar: string[];
  }) => void;
  onClose: () => void;
  addContrato?: (contrato: Omit<Contrato, 'id'>) => void;
  updateContrato?: (contrato: Contrato) => void;
}> = ({
  cliente,
  productos,
  servicios,
  contratos,
  clientes,
  remitos,
  usuarios,
  onSave,
  onClose,
  addContrato,
  updateContrato,
}) => {
  const [formData, setFormData] = useState<Partial<Cliente>>(cliente);
  const [contratosIniciales, setContratosIniciales] = useState<Omit<Contrato, 'id' | 'clienteId'>[]>([]);
  const [mapIndex, setMapIndex] = useState<number | null>(null);
  const [contratosAEliminar, setContratosAEliminar] = useState<Set<string>>(new Set());
  const [isContratoModalOpen, setIsContratoModalOpen] = useState(false);
  const [editingContrato, setEditingContrato] = useState<Partial<Contrato> | null>(null);
  const [isSearchingCuit, setIsSearchingCuit] = useState(false);
  const { showNotification } = useNotification();
  const { empresaSettings } = useDataStore();
  const { user: currentUser } = useAuth();

  const isInternal = currentUser?.tipo === TipoVendedor.INTERNO;

  const contratosVigentes = useMemo(() => {
    if (!cliente.id) return [];
    return contratos.filter(c => c.clienteId === cliente.id && c.estado === EstadoContrato.ACTIVO);
  }, [cliente.id, contratos]);

  const serviciosMap = useMemo(() => new Map(servicios.map(s => [s.id, s])), [servicios]);
  const productosMap = useMemo(() => new Map(productos.map(p => [p.id, p])), [productos]);

  const currentBalances = useMemo(() => {
    if (!cliente.id) return new Map<string, Map<string, number>>();
    const map = new Map<string, Map<string, number>>();
    remitos.filter(r => r.clienteId === cliente.id).forEach(r => {
      const sucId = r.sucursalId || 'main';
      if (!map.has(sucId)) map.set(sucId, new Map());
      const prodMap = map.get(sucId)!;
      r.movimientos.forEach(m => {
        const current = prodMap.get(m.productoId) || 0;
        prodMap.set(m.productoId, current + (m.entregados - m.recibidos));
      });
    });
    return map;
  }, [cliente.id, remitos]);

  const [auditStocks, setAuditStocks] = useState<{ sucursalId: string; productoId: string; cantidad: number }[]>([]);

  useEffect(() => {
    const initialAudit: { sucursalId: string; productoId: string; cantidad: number }[] = [];
    currentBalances.forEach((prodMap, sucId) => {
      prodMap.forEach((qty, prodId) => {
        if (qty !== 0) initialAudit.push({ sucursalId: sucId, productoId: prodId, cantidad: qty });
      });
    });
    setAuditStocks(initialAudit);
  }, [currentBalances]);

  const [cuitExistente, setCuitExistente] = useState<string | null>(null);
  const [nombreExistente, setNombreExistente] = useState<string | null>(null);
  const isNew = !cliente.id;

  useEffect(() => {
    if (!isNew) return;
    const cuitLimpio = unformatCuit(formData.cuit);
    if (cuitLimpio.length === 11) {
      const ce = clientes.find(c => unformatCuit(c.cuit) === cuitLimpio);
      setCuitExistente(ce ? ce.nombre : null);
    } else setCuitExistente(null);

    const nt = formData.nombre?.trim().toLowerCase();
    if (nt) {
      const ce = clientes.find(c => c.nombre.trim().toLowerCase() === nt);
      setNombreExistente(ce ? ce.nombre : null);
    } else setNombreExistente(null);
  }, [formData.cuit, formData.nombre, clientes, isNew]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: name === 'cuit' ? unformatCuit(value) : value }));
  };

  const handleCheckboxChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, checked } = e.target;
    setFormData(prev => ({ ...prev, [name]: checked }));
  };

  const handleSucursalChange = (index: number, field: keyof Sucursal, value: any) => {
    const newSucs = [...(formData.sucursales || [])];
    newSucs[index] = { ...newSucs[index], [field]: value };
    setFormData(prev => ({ ...prev, sucursales: newSucs }));
  };

  const toggleDiaReparto = (sucursalIndex: number, day: DiaSemana) => {
    const newSucs = [...(formData.sucursales || [])];
    const currentDays = newSucs[sucursalIndex].diasReparto || [];
    const newDays = currentDays.includes(day) ? currentDays.filter(d => d !== day) : [...currentDays, day];
    newSucs[sucursalIndex] = { ...newSucs[sucursalIndex], diasReparto: newDays };
    setFormData(prev => ({ ...prev, sucursales: newSucs }));
  };

  const handleSearchAddress = async (index: number) => {
    const direccion = formData.sucursales?.[index]?.direccion;
    if (!direccion) return showNotification('Ingrese una dirección', 'error');
    try {
      const q = direccion.toLowerCase().includes('argentina') ? direccion : `${direccion}, Argentina`;
      const resp = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}`);
      const data = await resp.json();
      if (data && data.length > 0) {
        const newSucs = [...(formData.sucursales || [])];
        newSucs[index] = { ...newSucs[index], lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
        setFormData(prev => ({ ...prev, sucursales: newSucs }));
        showNotification('Dirección validada.', 'success');
      } else showNotification('Dirección no encontrada.', 'error');
    } catch {
      showNotification('Error de búsqueda.', 'error');
    }
  };

  const handleSearchCuit = async () => {
    if (!formData.cuit || formData.cuit.length !== 11) {
      showNotification('Ingrese un CUIT válido de 11 dígitos.', 'error');
      return;
    }
    setIsSearchingCuit(true);
    try {
      const apiUrl = empresaSettings?.afipConfig?.apiUrl;
      const datosFiscales = await fetchDatosPadron(formData.cuit, apiUrl);
      setFormData(prev => ({
        ...prev,
        ...datosFiscales,
        nombre: prev.nombre || datosFiscales.nombreFiscal || '',
      }));
      showNotification('Datos fiscales obtenidos de AFIP.', 'success');
    } catch (error: any) {
      console.error(error);
      showNotification(error.message, 'error');
    } finally {
      setIsSearchingCuit(false);
    }
  };

  const addSucursal = useCallback(
    () => setFormData(prev => ({
      ...prev,
      sucursales: [...(prev.sucursales || []), { id: `suc_${Date.now()}`, nombre: '', direccion: '', diasReparto: [] }],
    })),
    []
  );
  const removeSucursal = (index: number) => setFormData(prev => ({
    ...prev,
    sucursales: prev.sucursales?.filter((_, i) => i !== index),
  }));

  const handleAuditChange = (sucursalId: string, productoId: string, value: string) => {
    const qty = parseInt(value) || 0;
    setAuditStocks(prev => {
      const others = prev.filter(a => !(a.sucursalId === sucursalId && a.productoId === productoId));
      return [...others, { sucursalId, productoId, cantidad: qty }];
    });
  };

  const handleAddStockItem = (sucursalId: string) => {
    const existingIds = new Set(auditStocks.filter(a => a.sucursalId === sucursalId).map(a => a.productoId));
    const candidate = productos.find(p => !existingIds.has(p.id) && p.estado === EstadoProducto.ACTIVO);
    if (candidate) {
      setAuditStocks(prev => [...prev, { sucursalId, productoId: candidate.id, cantidad: 0 }]);
    } else {
      showNotification('Todos los productos ya están listados.', 'error');
    }
  };

  const handleStockProductChange = (sucursalId: string, oldProductId: string, newProductId: string) => {
    setAuditStocks(prev => prev.map(a => (a.sucursalId === sucursalId && a.productoId === oldProductId)
      ? { ...a, productoId: newProductId }
      : a
    ));
  };

  const removeStockItem = (sucursalId: string, productoId: string) => {
    setAuditStocks(prev => prev.filter(a => !(a.sucursalId === sucursalId && a.productoId === productoId)));
  };

  const toggleDeleteContrato = (id: string) => {
    setContratosAEliminar(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSaveContrato = (nuevoContrato: any) => {
    if (isNew) {
      if (editingContrato && 'tempId' in editingContrato) {
        setContratosIniciales(prev => prev.map((c: any) => c.tempId === (editingContrato as any).tempId ? nuevoContrato : c));
        showNotification('Contrato actualizado en la lista.', 'success');
      } else {
        const tempId = Date.now();
        setContratosIniciales(prev => [...prev, { ...nuevoContrato, tempId }]);
        showNotification('Contrato agregado a la lista (Pendiente de guardar cliente).', 'success');
      }
    } else {
      if (nuevoContrato.id && updateContrato) {
        updateContrato(nuevoContrato as Contrato);
        showNotification('Contrato actualizado exitosamente.', 'success');
      } else if (addContrato) {
        addContrato({ ...nuevoContrato, clienteId: cliente.id });
        showNotification('Contrato creado exitosamente.', 'success');
      }
    }
    setIsContratoModalOpen(false);
    setEditingContrato(null);
  };

  const handleAddPrecioEspecial = () => {
    setFormData(prev => ({
      ...prev,
      preciosEspeciales: [...(prev.preciosEspeciales || []), { productoId: '', precio: 0 }],
    }));
  };

  const handleRemovePrecioEspecial = (index: number) => {
    setFormData(prev => ({
      ...prev,
      preciosEspeciales: prev.preciosEspeciales?.filter((_, i) => i !== index),
    }));
  };

  const handleUpdatePrecioEspecial = (index: number, field: keyof PrecioEspecial, value: any) => {
    const newPrecios = [...(formData.preciosEspeciales || [])];
    newPrecios[index] = { ...newPrecios[index], [field]: value };
    setFormData(prev => ({ ...prev, preciosEspeciales: newPrecios }));
  };

  const handleSubmit = useCallback((e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const stockDeltas: any[] = [];

    auditStocks.forEach(audit => {
      if (!audit.productoId) return;
      const currentQty = currentBalances.get(audit.sucursalId)?.get(audit.productoId) || 0;
      const delta = audit.cantidad - currentQty;
      if (delta !== 0) stockDeltas.push({ sucursalId: audit.sucursalId, productoId: audit.productoId, cantidad: delta });
    });

    onSave({
      cliente: {
        ...(formData as Cliente),
        stockInicial: stockDeltas,
        contratosIniciales: contratosIniciales.filter(c => c.servicioId).map(({ tempId, ...c }: any) => c),
        preciosEspeciales: formData.preciosEspeciales?.filter(p => p.productoId && p.precio > 0),
      },
      contratosAEliminar: Array.from(contratosAEliminar),
    });
  }, [formData, auditStocks, currentBalances, contratosIniciales, contratosAEliminar, onSave]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      } else if (e.altKey && (e.key === 'i' || e.key === 'I')) {
        e.preventDefault();
        addSucursal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSubmit, addSucursal]);

  const activeProductOptions = useMemo(
    () => productos.filter(p => p.estado === EstadoProducto.ACTIVO).map(p => ({ value: p.id, label: p.nombre })),
    [productos]
  );
  const repartidoresOptions = useMemo(
    () => [
      { value: '', label: 'Sin asignar' },
      ...usuarios.filter(u => u.rol === Rol.REPARTIDOR).map(u => ({ value: u.id, label: u.nombre })),
    ],
    [usuarios]
  );

  return (
    <>
      <form onSubmit={handleSubmit} className={dv.form}>
        <Card title="Información comercial y fiscal">
          <div className={dv.form}>
            <div className={dv.grid2}>
              <Input
                label="Nombre de fantasía (local)"
                name="nombre"
                value={formData.nombre || ''}
                onChange={handleChange}
                required
                error={nombreExistente ? `Atención: ya existe ${nombreExistente}` : undefined}
              />
              <div className={styles.cuitRow}>
                <Input
                  label="CUIT (sin guiones)"
                  name="cuit"
                  value={formData.cuit || ''}
                  onChange={handleChange}
                  error={cuitExistente ? `CUIT de ${cuitExistente}` : undefined}
                  placeholder="20123456789"
                />
                <Button
                  type="button"
                  onClick={handleSearchCuit}
                  disabled={isSearchingCuit || !formData.cuit || formData.cuit.length < 11}
                  title="Buscar datos oficiales (Requiere API)"
                  aria-label="Buscar CUIT en AFIP"
                >
                  {isSearchingCuit ? <Loader2 size={16} /> : <Search size={16} />}
                </Button>
              </div>
            </div>

            <div className={styles.subSection}>
              <Input label="Razón social (fiscal)" name="nombreFiscal" value={formData.nombreFiscal || ''} onChange={handleChange} placeholder="Ej: Perez Juan SRL" />
              <div className={dv.grid2}>
                <Select
                  label="Condición IVA"
                  name="tipoFacturacion"
                  value={formData.tipoFacturacion || ''}
                  onChange={handleChange}
                  options={[{ value: '', label: 'Seleccionar...' }, ...Object.values(TipoFacturacion).map(v => ({ value: v, label: v }))]}
                />
                <Input label="Dirección fiscal" name="direccionFiscal" value={formData.direccionFiscal || ''} onChange={handleChange} placeholder="Calle, altura, piso..." />
              </div>
              <div className={dv.grid3}>
                <Input label="Localidad" name="localidad" value={formData.localidad || ''} onChange={handleChange} />
                <Input label="Provincia" name="provincia" value={formData.provincia || ''} onChange={handleChange} />
                <Input label="CP" name="codPostal" value={formData.codPostal || ''} onChange={handleChange} />
              </div>
            </div>

            <div className={dv.grid2} style={{ alignItems: 'end' }}>
              <Select
                label="Estado"
                name="estado"
                value={formData.estado || EstadoCliente.ACTIVO}
                onChange={handleChange}
                options={[
                  { value: EstadoCliente.ACTIVO, label: 'Activo' },
                  { value: EstadoCliente.INACTIVO, label: 'Inactivo' },
                ]}
              />
              <label className={dv.checkRow} style={{ paddingBottom: 8 }}>
                <input
                  type="checkbox"
                  name="tieneCuentaCorriente"
                  checked={formData.tieneCuentaCorriente || false}
                  onChange={handleCheckboxChange}
                  className={styles.checkbox}
                />
                Habilitar cuenta corriente
              </label>
            </div>
          </div>
        </Card>

        <Card title="Sucursales de entrega y stock">
          <div className={dv.form}>
            {(formData.sucursales || []).map((suc, index) => (
              <div key={suc.id} className={styles.branchCard}>
                <div className={styles.branchRemove}>
                  <Button variant="ghost" size="sm" onClick={() => removeSucursal(index)} aria-label="Eliminar sucursal">
                    <Trash2 size={15} style={{ color: 'var(--color-danger)' }} />
                  </Button>
                </div>

                <div className={dv.grid2} style={{ paddingRight: 32 }}>
                  <Input
                    label="Nombre sucursal"
                    value={suc.nombre}
                    onChange={(e) => handleSucursalChange(index, 'nombre', e.target.value)}
                    placeholder="Ej: Principal / Depósito"
                  />
                  <div className={styles.addressRow}>
                    <Input
                      label="Dirección de entrega"
                      value={suc.direccion}
                      onChange={(e) => handleSucursalChange(index, 'direccion', e.target.value)}
                      required={isInternal}
                    />
                    <Button variant="secondary" size="sm" onClick={() => handleSearchAddress(index)} title="Validar dirección">
                      <Search size={14} />
                    </Button>
                    <Button variant={suc.lat ? 'primary' : 'secondary'} size="sm" onClick={() => setMapIndex(index)} title="Ubicar en mapa">
                      <MapPin size={14} />
                    </Button>
                  </div>
                </div>

                <div className={dv.form} style={{ gap: 'var(--space-2)' }}>
                  <p className={styles.sectionLabel}>Teléfonos de contacto {isInternal ? '*' : ''}</p>
                  {(formData.telefonos || []).map((tel, i) => (
                    <div key={i} className={styles.telRow}>
                      <Select
                        value={tel.tipo}
                        onChange={(e) => {
                          const newTels = [...(formData.telefonos || [])];
                          newTels[i] = { ...newTels[i], tipo: e.target.value as any };
                          setFormData(prev => ({ ...prev, telefonos: newTels }));
                        }}
                        options={Object.values(TipoTelefono).map(t => ({ value: t, label: t }))}
                      />
                      <Input
                        value={tel.numero}
                        onChange={(e) => {
                          const newTels = [...(formData.telefonos || [])];
                          newTels[i] = { ...newTels[i], numero: e.target.value };
                          setFormData(prev => ({ ...prev, telefonos: newTels }));
                        }}
                        required={isInternal && i === 0}
                      />
                    </div>
                  ))}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setFormData(prev => ({ ...prev, telefonos: [...(prev.telefonos || []), { tipo: TipoTelefono.CEL, numero: '' }] }))}
                  >
                    <Plus size={14} /> Teléfono
                  </Button>
                </div>

                <div className={styles.subSection}>
                  <p className={styles.sectionLabel}>Días de reparto y repartidores asignados</p>
                  <div className={styles.daysGrid}>
                    {Object.values(DiaSemana).map((day) => {
                      const isSelected = (suc.diasReparto || []).includes(day);
                      const assignedRepartidor = suc.repartidoresPorDia?.[day] || '';
                      return (
                        <div key={day} className={`${styles.dayCard} ${!isSelected ? styles.dayCardInactive : ''}`}>
                          <label className={dv.checkRow}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleDiaReparto(index, day)}
                              className={styles.checkbox}
                            />
                            <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>{day}</span>
                          </label>
                          {isSelected && (
                            <Select
                              value={assignedRepartidor}
                              onChange={(e) => {
                                const newSucs = [...(formData.sucursales || [])];
                                const newRepartidores = { ...(newSucs[index].repartidoresPorDia || {}) };
                                newRepartidores[day] = e.target.value || null;
                                newSucs[index] = { ...newSucs[index], repartidoresPorDia: newRepartidores };
                                setFormData(prev => ({ ...prev, sucursales: newSucs }));
                              }}
                              options={repartidoresOptions}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className={styles.subSection}>
                  <p className={styles.sectionLabel} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Package size={13} /> Inventario de envases
                  </p>
                  {auditStocks.filter(a => a.sucursalId === suc.id).map((item) => (
                    <div key={item.productoId} className={styles.stockItemRow}>
                      <SearchableSelect
                        options={activeProductOptions}
                        value={item.productoId}
                        onChange={(newId) => handleStockProductChange(suc.id, item.productoId, newId)}
                      />
                      <Input
                        type="number"
                        value={item.cantidad}
                        onChange={(e) => handleAuditChange(suc.id, item.productoId, e.target.value)}
                      />
                      <Button variant="ghost" size="sm" onClick={() => removeStockItem(suc.id, item.productoId)} aria-label="Quitar">
                        <Trash2 size={14} style={{ color: 'var(--color-danger)' }} />
                      </Button>
                    </div>
                  ))}
                  <Button variant="secondary" size="sm" onClick={() => handleAddStockItem(suc.id)}>
                    <Plus size={14} /> Agregar producto al stock
                  </Button>
                </div>
              </div>
            ))}

            <Button type="button" variant="secondary" onClick={addSucursal}>
              <Plus size={14} /> Agregar sucursal <span className={dv.shortcut}>(Alt+I)</span>
            </Button>
          </div>
        </Card>

        <Card title="Lista de precios personalizada">
          <div className={dv.form}>
            {(formData.preciosEspeciales || []).map((precio, index) => {
              const prod = productosMap.get(precio.productoId);
              const precioLista = prod?.precio || 0;
              return (
                <div key={index} className={styles.priceRow}>
                  <SearchableSelect
                    options={activeProductOptions}
                    value={precio.productoId}
                    onChange={(v) => handleUpdatePrecioEspecial(index, 'productoId', v)}
                    placeholder="Seleccionar producto..."
                  />
                  <Input
                    label="Precio especial"
                    type="number"
                    value={precio.precio}
                    onChange={(e) => handleUpdatePrecioEspecial(index, 'precio', parseFloat(e.target.value) || 0)}
                  />
                  <span className={dv.mutedCell} style={{ paddingBottom: 10 }}>
                    Lista: <strong>{formatCurrency(precioLista)}</strong>
                  </span>
                  <Button variant="danger" size="sm" onClick={() => handleRemovePrecioEspecial(index)} aria-label="Eliminar precio">
                    <Trash2 size={14} />
                  </Button>
                </div>
              );
            })}
            <Button variant="secondary" size="sm" onClick={handleAddPrecioEspecial}>
              <Plus size={14} /> Agregar precio especial
            </Button>
          </div>
        </Card>

        <Card
          title="Servicios y contratos"
          action={
            <Button size="sm" onClick={() => { setEditingContrato({ fechaInicio: getLocalDateString() }); setIsContratoModalOpen(true); }}>
              <Plus size={14} /> Agregar contrato
            </Button>
          }
        >
          <div className={dv.form}>
            {contratosIniciales.length > 0 && (
              <div className={dv.form} style={{ gap: 'var(--space-2)' }}>
                <p className={styles.sectionLabel}>Nuevos contratos (a guardar)</p>
                {contratosIniciales.map((c, idx) => (
                  <div key={idx} className={styles.contractCard}>
                    <div>
                      <p className={dv.primaryCell} style={{ margin: 0 }}>
                        {serviciosMap.get(c.servicioId)?.nombre || 'Servicio personalizado'}
                      </p>
                      <p className={dv.mutedCell} style={{ margin: '2px 0 0' }}>
                        Inicio: {new Date(c.fechaInicio).toLocaleDateString('es-AR')} · {formatCurrency(c.montoMensual || 0)}/mes
                      </p>
                    </div>
                    <div className={dv.actionGroup}>
                      <span className={`${dv.badge} ${dv.badgeInfo}`}>{c.tipo}</span>
                      <Button variant="ghost" size="sm" onClick={() => { setEditingContrato(c); setIsContratoModalOpen(true); }}>
                        <Pencil size={14} />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setContratosIniciales(prev => prev.filter((_, i) => i !== idx))}>
                        <Trash2 size={14} style={{ color: 'var(--color-danger)' }} />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {contratosVigentes.length > 0 && (
              <div className={dv.form} style={{ gap: 'var(--space-2)' }}>
                <p className={styles.sectionLabel}>Contratos activos</p>
                {contratosVigentes.map(c => (
                  <div key={c.id} className={`${styles.contractCard} ${styles.contractActive}`}>
                    <div>
                      <p className={dv.primaryCell} style={{ margin: 0 }}>
                        {serviciosMap.get(c.servicioId)?.nombre || 'Servicio personalizado'}
                      </p>
                      <p className={dv.mutedCell} style={{ margin: '2px 0 0' }}>
                        Inicio: {new Date(c.fechaInicio).toLocaleDateString('es-AR')} · {formatCurrency(c.montoMensual || 0)}/mes
                      </p>
                    </div>
                    <div className={dv.actionGroup}>
                      <span className={`${dv.badge} ${dv.badgeSuccess}`}>{c.tipo}</span>
                      <Button variant="ghost" size="sm" onClick={() => { setEditingContrato(c); setIsContratoModalOpen(true); }}>
                        <Pencil size={14} />
                      </Button>
                      <Button
                        variant={contratosAEliminar.has(c.id) ? 'danger' : 'ghost'}
                        size="sm"
                        onClick={() => toggleDeleteContrato(c.id)}
                      >
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {contratosIniciales.length === 0 && contratosVigentes.length === 0 && (
              <p className={dv.mutedCell} style={{ margin: 0 }}>Sin contratos activos.</p>
            )}
          </div>
        </Card>

        <div className={dv.formFooter}>
          <Button variant="secondary" onClick={onClose} size="lg">Cancelar</Button>
          <Button variant="primary" type="submit" size="lg">
            Guardar cambios <span className={dv.shortcut}>(Ctrl+Enter)</span>
          </Button>
        </div>
      </form>

      {mapIndex !== null && (
        <MapPickerModal
          initialLat={formData.sucursales?.[mapIndex]?.lat}
          initialLng={formData.sucursales?.[mapIndex]?.lng}
          initialAddress={formData.sucursales?.[mapIndex]?.direccion || ''}
          onConfirm={(lat, lng, address) => {
            const newSucs = [...(formData.sucursales || [])];
            newSucs[mapIndex] = { ...newSucs[mapIndex], lat, lng, direccion: address };
            setFormData(prev => ({ ...prev, sucursales: newSucs }));
            setMapIndex(null);
          }}
          onClose={() => setMapIndex(null)}
        />
      )}

      {isContratoModalOpen && (
        <Modal isOpen={isContratoModalOpen} onClose={() => { setIsContratoModalOpen(false); setEditingContrato(null); }}>
          <ContratoForm
            contrato={editingContrato || { fechaInicio: getLocalDateString() }}
            clientes={clientes}
            productos={productos}
            servicios={servicios}
            onSave={handleSaveContrato}
            onClose={() => { setIsContratoModalOpen(false); setEditingContrato(null); }}
            fixedClienteId={!isNew ? cliente.id : undefined}
            overrideSucursales={isNew ? formData.sucursales : undefined}
          />
        </Modal>
      )}
    </>
  );
};

const ClientesView: React.FC<ClientesViewProps> = ({
  clientes,
  remitos,
  productos,
  contratos,
  servicios,
  registrosPago,
  addCliente,
  updateCliente,
  deleteCliente,
  reactivarCliente,
  deleteContrato,
  addContrato,
  updateContrato,
}) => {
  const { usuarios, facturas } = useDataStore();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCliente, setEditingCliente] = useState<Partial<Cliente> | null>(null);
  const [clienteParaBaja, setClienteParaBaja] = useState<Cliente | null>(null);
  const [filter, setFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<EstadoCliente | 'todos'>(EstadoCliente.ACTIVO);
  const [paymentFilter, setPaymentFilter] = useState<'todos' | 'cta_cte' | 'contado'>('todos');
  const [expandedClienteId, setExpandedClienteId] = useState<string | null>(null);
  const [viewAccountClienteId, setViewAccountClienteId] = useState<string | null>(null);
  const { showNotification } = useNotification();
  const { user: currentUser } = useAuth();

  const selectedClienteParaCuenta = useMemo(
    () => (viewAccountClienteId ? clientes.find(c => c.id === viewAccountClienteId) || null : null),
    [viewAccountClienteId, clientes]
  );

  const filteredClientes = useMemo(() => {
    let list = clientes;
    if (currentUser?.tipo === TipoVendedor.EXTERNO) {
      list = list.filter(c => c.creadoPor === currentUser.id);
    }

    return list.filter(c => {
      const query = filter.toLowerCase();
      const matchesName = (c.nombre || '').toLowerCase().includes(query) ||
        (c.direccionFiscal || '').toLowerCase().includes(query) ||
        (c.sucursales || []).some(s => (s.direccion || '').toLowerCase().includes(query));

      const matchesStatus = statusFilter === 'todos' || c.estado === statusFilter;
      const matchesPayment = paymentFilter === 'todos' ||
        (paymentFilter === 'cta_cte' && c.tieneCuentaCorriente) ||
        (paymentFilter === 'contado' && !c.tieneCuentaCorriente);
      return matchesName && matchesStatus && matchesPayment;
    }).sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));
  }, [clientes, filter, statusFilter, paymentFilter, currentUser]);

  const productosMap = useMemo(() => new Map(productos.map(p => [p.id, p])), [productos]);
  const serviciosMap = useMemo(() => new Map(servicios.map(s => [s.id, s])), [servicios]);

  const deudasMap = useMemo(() => {
    const deudas = new Map<string, number>();
    clientes.forEach(cliente => {
      const rems = remitos.filter(r => r.clienteId === cliente.id && !r.esAjuste);
      const pagos = registrosPago.filter(p => p.clienteId === cliente.id);
      const peMap = new Map<string, number>(cliente.preciosEspeciales?.map(p => [p.productoId, p.precio] as [string, number]) || []);

      const totalRemitos = rems.reduce((sum, r) => sum + r.movimientos.reduce((s, m) => {
        const prod = productosMap.get(m.productoId);
        if (!prod) return s;
        return s + m.entregados * (peMap.get(m.productoId) ?? prod.precio);
      }, 0), 0);

      const totalPagos = pagos.reduce((sum, p) => sum + p.monto, 0);
      const saldo = totalRemitos - totalPagos;
      if (saldo > 0.01) deudas.set(cliente.id, saldo);
    });
    return deudas;
  }, [clientes, remitos, registrosPago, productosMap]);

  const stocksPorSucursal = useMemo(() => {
    const map = new Map<string, Map<string, Map<string, number>>>();
    remitos.forEach(r => {
      const sucursId = r.sucursalId || 'main';
      if (!map.has(r.clienteId)) map.set(r.clienteId, new Map());
      const cm = map.get(r.clienteId)!;
      if (!cm.has(sucursId)) cm.set(sucursId, new Map());
      const sm = cm.get(sucursId)!;
      r.movimientos.forEach(m => {
        const current = sm.get(m.productoId) || 0;
        sm.set(m.productoId, current + (m.entregados - m.recibidos));
      });
    });
    return map;
  }, [remitos]);

  const handleSave = ({
    cliente: c,
    contratosAEliminar,
  }: {
    cliente: Omit<Cliente, 'id' | 'estado'> | Cliente;
    contratosAEliminar: string[];
  }) => {
    try {
      if (contratosAEliminar.length > 0 && deleteContrato) {
        contratosAEliminar.forEach(id => deleteContrato(id));
      }
      if ('id' in c && c.id) {
        updateCliente(c as Cliente);
      } else {
        addCliente({ ...(c as Omit<Cliente, 'id' | 'estado'>), creadoPor: currentUser?.id });
      }
      showNotification('Guardado.', 'success');
      setIsModalOpen(false);
    } catch {
      showNotification('Error.', 'error');
    }
  };

  const openNewModal = useCallback(() => {
    if (currentUser?.rol !== Rol.ADMINISTRADOR && currentUser?.tipo !== TipoVendedor.INTERNO && currentUser?.tipo !== TipoVendedor.EXTERNO) return;
    setEditingCliente({
      estado: EstadoCliente.ACTIVO,
      sucursales: [{ id: 'main', nombre: 'Casa Central', direccion: '', diasReparto: [] }],
      telefonos: [{ tipo: TipoTelefono.CEL, numero: '' }],
    });
    setIsModalOpen(true);
  }, [currentUser]);

  useEffect(() => {
    const handleGlobalKeys = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 'n' || e.key === 'N') && !isModalOpen) {
        e.preventDefault();
        openNewModal();
      }
    };
    window.addEventListener('keydown', handleGlobalKeys);
    return () => window.removeEventListener('keydown', handleGlobalKeys);
  }, [isModalOpen, openNewModal]);

  if (isModalOpen) {
    return (
      <div className={dv.container}>
        <div className={styles.backHeader}>
          <Button variant="ghost" size="sm" onClick={() => setIsModalOpen(false)} aria-label="Volver">
            <ArrowLeft size={18} />
          </Button>
          <h1 className={dv.title}>Ficha de cliente</h1>
        </div>
        <ClienteForm
          cliente={editingCliente || {}}
          productos={productos}
          servicios={servicios}
          contratos={contratos}
          clientes={clientes}
          remitos={remitos}
          usuarios={usuarios}
          onSave={handleSave}
          onClose={() => setIsModalOpen(false)}
          addContrato={addContrato}
          updateContrato={updateContrato}
        />
      </div>
    );
  }

  return (
    <div className={dv.container}>
      <div className={dv.headerRow}>
        <div>
          <h1 className={dv.title}>Clientes</h1>
          <p className={dv.subtitle}>{filteredClientes.length} cliente(s) en listado</p>
        </div>
        <Button onClick={openNewModal}>
          <Plus size={16} /> Nuevo cliente <span className={dv.shortcut}>(Alt+N)</span>
        </Button>
      </div>

      {currentUser?.tipo === TipoVendedor.EXTERNO && (
        <div className={`${dv.banner} ${dv.bannerInfo}`}>
          <div>
            <strong>Modo revendedor externo</strong>
            <p style={{ margin: '2px 0 0' }}>
              Solo estás viendo los clientes creados por vos. Si necesitás ver clientes de la empresa, contactá al administrador.
            </p>
          </div>
        </div>
      )}

      <div className={styles.filterBar}>
        <div className={dv.searchWrap}>
          <Input
            placeholder="Buscar por nombre o dirección..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>

        <div className={dv.toolbarGroup}>
          <div className={dv.segmented}>
            {(['Activo', 'Inactivo', 'todos'] as const).map(s => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s as any)}
                className={`${dv.segButton} ${statusFilter === s ? dv.segButtonActive : ''}`}
              >
                {s === 'todos' ? 'Todos' : s}
              </button>
            ))}
          </div>

          <div className={dv.segmented}>
            <button
              type="button"
              onClick={() => setPaymentFilter('todos')}
              className={`${dv.segButton} ${paymentFilter === 'todos' ? dv.segButtonActive : ''}`}
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() => setPaymentFilter('cta_cte')}
              className={`${dv.segButton} ${paymentFilter === 'cta_cte' ? dv.segButtonActive : ''}`}
            >
              Cta. Cte.
            </button>
            <button
              type="button"
              onClick={() => setPaymentFilter('contado')}
              className={`${dv.segButton} ${paymentFilter === 'contado' ? dv.segButtonActive : ''}`}
            >
              Contado
            </button>
          </div>
        </div>
      </div>

      <div className={styles.clientList}>
        {filteredClientes.length === 0 ? (
          <div className={dv.empty}>No se encontraron clientes.</div>
        ) : (
          filteredClientes.map(cliente => {
            const isExpanded = expandedClienteId === cliente.id;
            const deuda = deudasMap.get(cliente.id) || 0;
            const clienteStocks = stocksPorSucursal.get(cliente.id);
            const activeContracts = contratos.filter(c => c.clienteId === cliente.id && c.estado === EstadoContrato.ACTIVO);

            const contractsBySucursal = activeContracts.reduce((acc, contrato) => {
              const key = contrato.sucursalId || 'general';
              if (!acc[key]) acc[key] = [];
              const existingGroup = acc[key].find(g => g.servicioId === contrato.servicioId);
              if (existingGroup) existingGroup.cantidad++;
              else {
                acc[key].push({
                  servicioId: contrato.servicioId,
                  nombre: serviciosMap.get(contrato.servicioId)?.nombre || 'Servicio',
                  cantidad: 1,
                });
              }
              return acc;
            }, {} as Record<string, { servicioId: string; nombre: string; cantidad: number }[]>);

            const hasGeneralContracts = contractsBySucursal['general'] && contractsBySucursal['general'].length > 0;
            const canEdit = currentUser?.rol === Rol.ADMINISTRADOR ||
              currentUser?.tipo === TipoVendedor.INTERNO ||
              (currentUser?.tipo === TipoVendedor.EXTERNO && cliente.creadoPor === currentUser.id);

            return (
              <div key={cliente.id} className={`${styles.clientCard} ${cliente.estado === 'Inactivo' ? styles.clientInactive : ''}`}>
                <div className={styles.clientRow} onClick={() => setExpandedClienteId(isExpanded ? null : cliente.id)}>
                  <div>
                    <div className={styles.clientNameRow}>
                      <h3 className={styles.clientName}>{cliente.nombre}</h3>
                      {deuda > 0.01 && <span className={`${dv.badge} ${dv.badgeDanger}`}>Deuda: {formatCurrency(deuda)}</span>}
                      {activeContracts.length > 0 && <span className={`${dv.badge} ${dv.badgeSuccess}`}>{activeContracts.length} serv.</span>}
                    </div>
                    <p className={styles.clientMeta}>
                      {cliente.sucursales.length} punto(s) · {cliente.tieneCuentaCorriente ? 'Cuenta corriente' : 'Contado'}
                    </p>
                  </div>

                  <div className={dv.actionGroup}>
                    {canEdit && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Editar ${cliente.nombre}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingCliente(cliente);
                          setIsModalOpen(true);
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
                </div>

                {isExpanded && (
                  <div className={styles.clientDetails}>
                    <div className={dv.grid2}>
                      <div className={dv.form} style={{ gap: 'var(--space-2)' }}>
                        <ul className={styles.infoList}>
                          {cliente.nombreFiscal && <li><strong>Raz. Soc.:</strong> {cliente.nombreFiscal}</li>}
                          {cliente.cuit && <li className={dv.mono}><strong>CUIT:</strong> {cliente.cuit}</li>}
                          {cliente.direccionFiscal && <li><strong>Dir. Fiscal:</strong> {cliente.direccionFiscal}</li>}
                          {(cliente.telefonos || []).map((tel, i) => (
                            <li key={i}><strong>{tel.tipo}:</strong> {tel.numero}</li>
                          ))}
                        </ul>

                        {hasGeneralContracts && (
                          <div className={styles.sucursalBox}>
                            <p className={styles.sectionLabel} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <ClipboardList size={13} /> Contratos generales
                            </p>
                            {contractsBySucursal['general'].map((group, idx) => (
                              <div key={idx} style={{ display: 'flex', gap: 8, fontSize: 'var(--text-xs)' }}>
                                <span className={`${dv.badge} ${dv.badgeSuccess}`}>{group.cantidad}×</span>
                                <strong>{group.nombre}</strong>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className={dv.form} style={{ gap: 'var(--space-2)' }}>
                        {[...cliente.sucursales].sort((a, b) => a.nombre.localeCompare(b.nombre)).map((suc, i) => {
                          const sucStockMap = clienteStocks?.get(suc.id);
                          const branchContracts = contractsBySucursal[suc.id] || [];
                          return (
                            <div key={i} className={styles.sucursalBox}>
                              <div className={styles.sucursalHeader}>
                                <div>
                                  <p className={dv.primaryCell} style={{ margin: 0 }}>{suc.nombre}</p>
                                  <p className={dv.mutedCell} style={{ margin: '2px 0 0' }}>{suc.direccion}</p>
                                </div>
                                {suc.lat && (
                                  <a
                                    href={`https://www.google.com/maps/search/?api=1&query=${suc.lat},${suc.lng}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    aria-label="Abrir en Google Maps"
                                    style={{ color: 'var(--color-success)' }}
                                  >
                                    <MapPin size={16} />
                                  </a>
                                )}
                              </div>

                              {branchContracts.length > 0 && (
                                <div className={styles.chips}>
                                  {branchContracts.map((c, idx) => (
                                    <span key={idx} className={`${dv.badge} ${dv.badgeSuccess}`}>
                                      {c.cantidad}× {c.nombre}
                                    </span>
                                  ))}
                                </div>
                              )}

                              <div className={styles.chips}>
                                {sucStockMap ? (
                                  Array.from(sucStockMap.entries()).map(([prodId, qty]) => qty > 0 && (
                                    <span key={prodId} className={`${dv.badge} ${dv.badgeInfo}`}>
                                      {qty} {productosMap.get(prodId)?.nombre}
                                    </span>
                                  ))
                                ) : (
                                  <span className={dv.mutedCell}>Sin envases.</span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {(currentUser?.rol === Rol.ADMINISTRADOR || currentUser?.tipo === TipoVendedor.INTERNO) && (
                      <div className={styles.detailFooter}>
                        <Button
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setViewAccountClienteId(cliente.id);
                          }}
                        >
                          <BookOpen size={14} /> Estado de cuenta
                        </Button>
                        {currentUser?.rol === Rol.ADMINISTRADOR && (
                          cliente.estado === 'Activo' ? (
                            <Button variant="danger" size="sm" onClick={(e) => { e.stopPropagation(); setClienteParaBaja(cliente); }}>
                              Dar de baja
                            </Button>
                          ) : (
                            <Button variant="secondary" size="sm" onClick={(e) => { e.stopPropagation(); reactivarCliente(cliente.id); }}>
                              Reactivar
                            </Button>
                          )
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {clienteParaBaja && (
        <Modal isOpen={!!clienteParaBaja} onClose={() => setClienteParaBaja(null)}>
          <div className={styles.deleteDialog}>
            <div className={styles.deleteIcon}>
              <Trash2 size={24} />
            </div>
            <h2 className={dv.title}>¿Inactivar cliente?</h2>
            <p className={dv.subtitle}>El cliente pasará a estado inactivo pero se conservará su historial.</p>
            <div className={dv.actionGroup}>
              <Button variant="secondary" onClick={() => setClienteParaBaja(null)}>Cancelar</Button>
              <Button
                variant="danger"
                onClick={() => {
                  deleteCliente(clienteParaBaja.id);
                  setClienteParaBaja(null);
                  showNotification('Inactivado.', 'success');
                }}
              >
                Confirmar baja
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {viewAccountClienteId && selectedClienteParaCuenta && (
        <Modal isOpen={!!viewAccountClienteId} onClose={() => setViewAccountClienteId(null)}>
          <AccountStatement
            cliente={selectedClienteParaCuenta}
            facturas={facturas}
            remitos={remitos}
            productos={productos}
            registrosPago={registrosPago}
          />
        </Modal>
      )}
    </div>
  );
};

export default ClientesView;
