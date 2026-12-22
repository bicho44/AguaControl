import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { Pencil, Plus, Trash2, Wallet } from 'lucide-react';
import {
  Usuario,
  Remito,
  Cliente,
  TipoVendedor,
  MetodoPago,
  Producto,
  PagoDetalle,
  VentaVendedor,
  RegistroPago,
  Rol,
  EstadoProducto,
  Gasto,
} from '../types';
import Modal from '../components/Modal';
import { Button, Card, Input, Select } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';
import styles from './UsuariosView.module.css';
import { formatCurrency } from '../src/shared/utils';
import { useNotification } from '../context/NotificationContext';
import SearchableSelect from '../components/SearchableSelect';
import CajaUnifiedForm from '../components/CajaUnifiedForm';
import RemitoForm from '../components/RemitoForm';

interface UsuariosViewProps {
  usuarios: Usuario[];
  registrosPago: RegistroPago[];
  remitos: Remito[];
  clientes: Cliente[];
  productos: Producto[];
  ventasVendedor: VentaVendedor[];
  gastos: Gasto[];
  addUsuario: (usuario: Omit<Usuario, 'id'>) => void;
  updateUsuario: (usuario: Usuario) => void;
  addVentaVendedor: (venta: Omit<VentaVendedor, 'id' | 'pagoIds'> & { pagos?: PagoDetalle[] }) => void;
  addPagoManual: (pago: any) => Promise<void>;
  addGasto: (gasto: any) => Promise<void>;
  addRemito: (remito: any) => Promise<void>;
  updateRegistroPago: (pago: RegistroPago) => Promise<void>;
  updateVentaVendedor: (venta: VentaVendedor) => Promise<void>;
  updateRemito: (remito: any) => Promise<void>;
  addPagoToFactura: (facturaId: string, fecha: string, pagos: PagoDetalle[]) => Promise<void>;
  deleteRegistroPago: (id: string) => Promise<void>;
  deleteVentaVendedor: (id: string) => Promise<void>;
  deleteRemito: (id: string) => Promise<void>;
  causasRecambio: any[];
  facturas: any[];
}

const UsuarioForm: React.FC<{
  usuario: Partial<Usuario>;
  productos: Producto[];
  clientes: Cliente[];
  onSave: (usuario: Omit<Usuario, 'id'> | Usuario) => void;
  onClose: () => void;
}> = ({ usuario, productos, clientes, onSave, onClose }) => {
  const [formData, setFormData] = useState({
    comisiones: [],
    preciosEspeciales: [],
    ...usuario,
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handlePrecioEspecialChange = (index: number, field: 'productoId' | 'precio', value: string) => {
    const newPrecios = [...(formData.preciosEspeciales || [])];
    newPrecios[index] = {
      ...newPrecios[index],
      [field]: field === 'precio' ? (value === '' ? 0 : Number(value)) : value,
    };
    setFormData(prev => ({ ...prev, preciosEspeciales: newPrecios }));
  };

  const handleComisionChange = (index: number, field: 'productoId' | 'monto', value: string) => {
    const newComisiones = [...(formData.comisiones || [])];
    newComisiones[index] = {
      ...newComisiones[index],
      [field]: field === 'monto' ? (value === '' ? 0 : Number(value)) : value,
    };
    setFormData(prev => ({ ...prev, comisiones: newComisiones }));
  };

  const handleSubmit = useCallback((e?: React.FormEvent) => {
    if (e) e.preventDefault();
    onSave(formData as Usuario);
  }, [formData, onSave]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSubmit]);

  const productosActivos = useMemo(() => productos.filter(p => p.estado === EstadoProducto.ACTIVO), [productos]);
  const isInternal = formData.tipo === TipoVendedor.INTERNO;
  const isExternal = formData.tipo === TipoVendedor.EXTERNO;

  return (
    <form onSubmit={handleSubmit} className={`${dv.form} ${styles.formScroll}`}>
      <h2 className={dv.title}>{usuario.id ? 'Editar' : 'Nuevo'} usuario</h2>

      <Input label="Nombre completo" name="nombre" value={formData.nombre || ''} onChange={handleChange} required />
      <Input label="Correo electrónico" type="email" name="email" value={formData.email || ''} onChange={handleChange} required />
      <Input label="Contraseña" type="password" name="password" placeholder="Solo para cambiar..." onChange={handleChange} />

      <div className={dv.grid2}>
        <Select
          label="Rol"
          name="rol"
          value={formData.rol || ''}
          onChange={handleChange}
          options={Object.values(Rol).map(r => ({ value: r, label: r }))}
          required
        />
        <Select
          label="Tipo"
          name="tipo"
          value={formData.tipo || ''}
          onChange={handleChange}
          options={[
            { value: TipoVendedor.INTERNO, label: 'Interno (Empleado)' },
            { value: TipoVendedor.EXTERNO, label: 'Externo (Revendedor)' },
          ]}
          required
        />
      </div>

      {formData.rol === Rol.CLIENTE && (
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Vincular con cliente</legend>
          <SearchableSelect
            options={clientes.filter(c => c.estado === 'Activo').map(c => ({ value: c.id, label: c.nombre }))}
            value={formData.clienteId || ''}
            onChange={(v) => setFormData(prev => ({ ...prev, clienteId: v }))}
            placeholder="Seleccione un cliente..."
          />
          <p className={dv.mutedCell} style={{ margin: 0 }}>
            Permite al usuario ver su estado de cuenta personal al iniciar sesión.
          </p>
        </fieldset>
      )}

      {isInternal && formData.rol !== Rol.CLIENTE && (
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Comisiones por producto</legend>
          {(formData.comisiones || []).map((comision, index) => (
            <div key={index} className={styles.itemRow}>
              <SearchableSelect
                options={productosActivos.map(p => ({ value: p.id, label: p.nombre }))}
                value={comision.productoId}
                onChange={(v) => handleComisionChange(index, 'productoId', v)}
              />
              <Input
                type="number"
                value={comision.monto}
                onChange={(e) => handleComisionChange(index, 'monto', e.target.value)}
                step="0.01"
                placeholder="$ Comisión"
              />
              <Button
                variant="danger"
                size="sm"
                aria-label="Eliminar comisión"
                onClick={() => setFormData({ ...formData, comisiones: formData.comisiones?.filter((_, i) => i !== index) })}
              >
                <Trash2 size={14} />
              </Button>
            </div>
          ))}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setFormData({ ...formData, comisiones: [...(formData.comisiones || []), { productoId: '', monto: 0 }] })}
          >
            <Plus size={14} /> Agregar comisión
          </Button>
        </fieldset>
      )}

      {isExternal && (
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Precios de reventa especiales</legend>
          {(formData.preciosEspeciales || []).map((precio, index) => (
            <div key={index} className={styles.itemRow}>
              <SearchableSelect
                options={productosActivos.map(p => ({ value: p.id, label: p.nombre }))}
                value={precio.productoId}
                onChange={(v) => handlePrecioEspecialChange(index, 'productoId', v)}
              />
              <Input
                type="number"
                value={precio.precio}
                onChange={(e) => handlePrecioEspecialChange(index, 'precio', e.target.value)}
                step="0.01"
              />
              <Button
                variant="danger"
                size="sm"
                aria-label="Eliminar precio"
                onClick={() => setFormData({ ...formData, preciosEspeciales: formData.preciosEspeciales?.filter((_, i) => i !== index) })}
              >
                <Trash2 size={14} />
              </Button>
            </div>
          ))}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setFormData({ ...formData, preciosEspeciales: [...(formData.preciosEspeciales || []), { productoId: '', precio: 0 }] })}
          >
            <Plus size={14} /> Agregar precio
          </Button>
        </fieldset>
      )}

      <div className={dv.formFooter}>
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button variant="primary" type="submit">
          Guardar usuario <span className={dv.shortcut}>(Ctrl+Enter)</span>
        </Button>
      </div>
    </form>
  );
};

const VendorAccountModal: React.FC<{
  user: Usuario;
  ventas: VentaVendedor[];
  pagos: RegistroPago[];
  gastos: Gasto[];
  remitos: Remito[];
  clientes: Cliente[];
  vendedores: Usuario[];
  productos: Producto[];
  productosMap: Map<string, Producto>;
  onClose: () => void;
  onSaveMovement: (data: any, type: 'REMITO' | 'PAGO' | 'GASTO') => Promise<void>;
  onSaveRemito: (remito: Remito) => Promise<void>;
  onDeletePayment: (id: string) => Promise<void>;
  onDeleteSale: (id: string) => Promise<void>;
  onDeleteRemito: (id: string) => Promise<void>;
  registrosPago: RegistroPago[];
  causasRecambio: any[];
  facturas: any[];
  onAddPagoToFactura: any;
}> = ({
  user,
  ventas,
  pagos,
  gastos,
  remitos,
  clientes,
  vendedores,
  productos,
  productosMap,
  onClose,
  onSaveMovement,
  onSaveRemito,
  onDeletePayment,
  onDeleteSale,
  onDeleteRemito,
  registrosPago,
  causasRecambio,
  facturas,
  onAddPagoToFactura,
}) => {
  const { showNotification } = useNotification();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isRemitoOpen, setIsRemitoOpen] = useState(false);
  const [remitoData, setRemitoData] = useState<any>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<any | null>(null);

  const { saldoPendiente, historial } = useMemo(() => {
    const misVentas = ventas.filter(v => v.vendedorId === user.id && !v.clienteId);
    const misRemitos = remitos.filter(r => r.vendedorId === user.id && !r.clienteId && !r.esAjuste);
    const misPagos = pagos.filter(p => p.vendedorId === user.id);
    const misGastos = gastos.filter(g => g.vendedorId === user.id);

    let comprado = 0;
    let totalG = 0;
    const historialCombinado: any[] = [];

    misVentas.forEach(v => {
      let totalVenta = 0;
      v.movimientos.forEach(m => {
        const prod = productosMap.get(m.productoId);
        if (prod) {
          const precioEsp = user.preciosEspeciales?.find(p => p.productoId === m.productoId)?.precio;
          const precioFinal = (m.precioUnitario !== undefined && m.precioUnitario !== null)
            ? m.precioUnitario
            : (precioEsp || prod.precioReventa || prod.precio);
          totalVenta += m.cantidad * precioFinal;
        }
      });
      comprado += totalVenta;
      historialCombinado.push({
        id: v.id,
        type: 'sale',
        fecha: v.fecha,
        concepto: 'Compra de stock (Histórica)',
        monto: -totalVenta,
        detalle: `${v.movimientos.length} items`,
        original: v,
      });
    });

    misRemitos.forEach(r => {
      let totalRemito = 0;
      const defaultPriceType = user.tipo === TipoVendedor.EXTERNO ? 'reventa' : 'lista';
      r.movimientos.forEach(m => {
        const prod = productosMap.get(m.productoId);
        if (prod) {
          const precioEsp = user.preciosEspeciales?.find(p => p.productoId === m.productoId)?.precio;
          const precioSugerido = defaultPriceType === 'reventa' ? (prod.precioReventa || prod.precio) : prod.precio;
          const precioFinal = m.precioUnitario || precioEsp || precioSugerido;
          totalRemito += m.entregados * precioFinal;
        }
      });
      comprado += totalRemito;
      historialCombinado.push({
        id: r.id,
        type: 'remito',
        fecha: r.fecha,
        concepto: `Compra de stock (#${r.puntoVenta}-${r.numero})`,
        monto: -totalRemito,
        detalle: `${r.movimientos.length} items`,
        original: r,
      });
    });

    misGastos.forEach(g => {
      const montoGasto = g.pagos.reduce((sum, p) => sum + p.monto, 0);
      totalG += montoGasto;
      historialCombinado.push({
        id: g.id,
        type: 'expense',
        fecha: g.fecha,
        concepto: `Gasto asignado: ${g.concepto}`,
        monto: -montoGasto,
        detalle: g.nroRecibo ? `Recibo: ${g.nroRecibo}` : '-',
        original: g,
      });
    });

    const pagosAgrupados = misPagos.reduce((acc: Record<string, RegistroPago[]>, p) => {
      const k = p.origen.id;
      if (!acc[k]) acc[k] = [];
      acc[k].push(p);
      return acc;
    }, {});

    let pagado = 0;
    Object.values(pagosAgrupados).forEach((grupo: RegistroPago[]) => {
      const p1 = grupo[0];
      const totalGrupo = grupo.reduce((sum, p) => sum + p.monto, 0);
      pagado += totalGrupo;

      let detalle = p1.concepto || '-';
      if (p1.clienteId) {
        const cli = clientes.find(c => c.id === p1.clienteId);
        detalle = `Cliente: ${cli?.nombre || 'N/A'}${p1.concepto ? ` - ${p1.concepto}` : ''}`;
      }

      historialCombinado.push({
        id: p1.origen.id,
        type: 'payment',
        fecha: p1.fecha,
        concepto: `Pago (${grupo.length > 1 ? 'Múltiple' : p1.metodo})`,
        monto: totalGrupo,
        detalle,
        original: grupo,
      });
    });

    historialCombinado.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

    return {
      saldoPendiente: (comprado + totalG) - pagado,
      historial: historialCombinado,
    };
  }, [ventas, remitos, pagos, gastos, user.id, productosMap, user.preciosEspeciales, user.tipo, clientes]);

  const handleOpenEdit = (h: any) => {
    if (h.type === 'remito') {
      setRemitoData(h.original);
      setIsRemitoOpen(true);
    } else {
      setIsFormOpen(true);
    }
  };

  const handleExecuteDelete = async () => {
    if (!confirmDeleteItem) return;
    const { id, type, original } = confirmDeleteItem;
    setDeletingId(id);
    try {
      if (type === 'payment') {
        const pagosArray = original as RegistroPago[];
        await Promise.all(pagosArray.map(p => onDeletePayment(p.id)));
      } else if (type === 'sale') {
        await onDeleteSale(id);
      } else if (type === 'remito') {
        await onDeleteRemito(id);
      }
      showNotification('Registro eliminado.', 'success');
    } catch (e) {
      console.error(e);
      showNotification('Error al eliminar el registro.', 'error');
    } finally {
      setDeletingId(null);
      setConfirmDeleteItem(null);
    }
  };

  return (
    <Modal isOpen={true} onClose={onClose}>
      <div className={dv.container}>
        <div className={styles.accountHeader}>
          <div>
            <h2 className={dv.title}>Cuenta corriente</h2>
            <p className={dv.subtitle}>{user.nombre} ({user.tipo})</p>
          </div>
          <div className={dv.right}>
            <p className={dv.kpiLabel} style={{ margin: 0 }}>Saldo deudor</p>
            <p className={styles.accountBalance} style={{ color: saldoPendiente > 0 ? 'var(--color-danger)' : 'var(--color-success)' }}>
              {formatCurrency(saldoPendiente)}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button size="sm" onClick={() => setIsFormOpen(true)}>
            <Plus size={14} /> Registrar movimiento
          </Button>
        </div>

        <div className={styles.scrollTable}>
          <table className={dv.table}>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Movimiento</th>
                <th>Detalle</th>
                <th className={dv.right}>Importe</th>
                <th className={dv.right}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {historial.map((h, i) => (
                <tr key={i}>
                  <td className={dv.mono}>{new Date(h.fecha + 'T00:00:00').toLocaleDateString('es-AR')}</td>
                  <td className={dv.primaryCell}>{h.concepto}</td>
                  <td className={dv.mutedCell}>{h.detalle}</td>
                  <td className={`${dv.num} ${h.monto < 0 ? dv.numDanger : dv.numSuccess}`}>
                    {h.monto < 0 ? '-' : '+'}{formatCurrency(Math.abs(h.monto))}
                  </td>
                  <td className={dv.right}>
                    <div className={dv.actionGroup}>
                      <Button variant="ghost" size="sm" onClick={() => handleOpenEdit(h)} aria-label="Editar">
                        <Pencil size={14} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmDeleteItem(h)}
                        disabled={deletingId === h.id}
                        aria-label="Eliminar"
                      >
                        <Trash2 size={14} style={{ color: 'var(--color-danger)' }} />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {historial.length === 0 && (
                <tr>
                  <td colSpan={5} className={dv.empty}>Sin movimientos registrados.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className={dv.formFooter}>
          <Button variant="secondary" onClick={onClose}>Cerrar</Button>
        </div>

        {confirmDeleteItem && (
          <Modal isOpen={true} onClose={() => setConfirmDeleteItem(null)}>
            <div className={dv.form}>
              <h2 className={dv.title}>¿Eliminar registro?</h2>
              <p className={dv.subtitle}>Se ajustará el saldo de la cuenta corriente.</p>
              <div className={dv.formFooter}>
                <Button variant="secondary" onClick={() => setConfirmDeleteItem(null)}>Cancelar</Button>
                <Button variant="danger" onClick={handleExecuteDelete} disabled={!!deletingId}>
                  {deletingId ? 'Eliminando...' : 'Eliminar'}
                </Button>
              </div>
            </div>
          </Modal>
        )}

        {isFormOpen && (
          <Modal isOpen={isFormOpen} onClose={() => setIsFormOpen(false)}>
            <CajaUnifiedForm
              initialType="VENTA"
              productos={productos}
              clientes={clientes}
              vendedores={vendedores}
              currentUser={user}
              remitos={remitos}
              registrosPago={registrosPago}
              causasRecambio={[]}
              onSaveRemito={async (r) => {
                await onSaveMovement(r, 'REMITO');
                setIsFormOpen(false);
              }}
              onSaveGasto={async (g) => {
                await onSaveMovement(g, 'GASTO');
                setIsFormOpen(false);
              }}
              onAddCliente={async () => ''}
              onClose={() => setIsFormOpen(false)}
            />
          </Modal>
        )}

        {isRemitoOpen && (
          <Modal isOpen={isRemitoOpen} onClose={() => setIsRemitoOpen(false)}>
            <RemitoForm
              remito={remitoData}
              clientes={[]}
              vendedores={vendedores}
              productos={productos}
              currentUser={user}
              onAddCliente={async () => ''}
              onSave={async (r) => {
                await onSaveRemito(r as Remito);
                setIsRemitoOpen(false);
              }}
              onClose={() => setIsRemitoOpen(false)}
              remitos={remitos}
              registrosPago={registrosPago}
              causasRecambio={causasRecambio}
              facturas={facturas}
              onAddPagoToFactura={onAddPagoToFactura}
            />
          </Modal>
        )}
      </div>
    </Modal>
  );
};

const UsuariosView: React.FC<UsuariosViewProps> = ({
  usuarios,
  registrosPago,
  remitos,
  clientes,
  productos,
  ventasVendedor,
  gastos,
  addUsuario,
  updateUsuario,
  addPagoManual,
  addGasto,
  updateRegistroPago,
  deleteRegistroPago,
  deleteVentaVendedor,
  addRemito,
  updateRemito,
  deleteRemito,
  addPagoToFactura,
  causasRecambio,
  facturas,
}) => {
  const [editingUsuario, setEditingUsuario] = useState<Partial<Usuario> | null>(null);
  const [viewAccountUser, setViewAccountUser] = useState<Usuario | null>(null);
  const { showNotification } = useNotification();

  const productosMap = useMemo(() => new Map(productos.map(p => [p.id, p])), [productos]);
  const sortedUsuarios = useMemo(() => [...usuarios].sort((a, b) => a.nombre.localeCompare(b.nombre)), [usuarios]);

  const handleSaveUsuario = (u: Omit<Usuario, 'id'> | Usuario) => {
    try {
      if ('id' in u) updateUsuario(u as Usuario);
      else addUsuario(u as Omit<Usuario, 'id'>);
      showNotification('Guardado con éxito.', 'success');
      setEditingUsuario(null);
    } catch {
      showNotification('Error al guardar.', 'error');
    }
  };

  const handleSaveMovement = async (data: any, type: 'REMITO' | 'PAGO' | 'GASTO') => {
    try {
      if (type === 'REMITO') {
        if (data.id) await updateRemito(data);
        else await addRemito(data);
        showNotification('Operación de stock registrada.', 'success');
      } else if (type === 'GASTO') {
        await addGasto(data);
        showNotification('Gasto registrado.', 'success');
      } else {
        if (data.id) await updateRegistroPago(data);
        else await addPagoManual(data);
        showNotification('Pago registrado.', 'success');
      }
    } catch (e) {
      console.error(e);
      showNotification('Error al guardar movimiento.', 'error');
    }
  };

  const openNewModal = useCallback(() => {
    setEditingUsuario({ rol: Rol.REPARTIDOR, tipo: TipoVendedor.INTERNO });
  }, []);

  useEffect(() => {
    const handleGlobalKeys = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 'n' || e.key === 'N') && !editingUsuario && !viewAccountUser) {
        e.preventDefault();
        openNewModal();
      }
    };
    window.addEventListener('keydown', handleGlobalKeys);
    return () => window.removeEventListener('keydown', handleGlobalKeys);
  }, [editingUsuario, viewAccountUser, openNewModal]);

  return (
    <div className={dv.container}>
      <div className={dv.headerRow}>
        <div>
          <h1 className={dv.title}>Usuarios del sistema</h1>
          <p className={dv.subtitle}>{sortedUsuarios.length} usuario(s) registrados</p>
        </div>
        <Button onClick={openNewModal}>
          <Plus size={16} /> Nuevo usuario <span className={dv.shortcut}>(Alt+N)</span>
        </Button>
      </div>

      <div className={dv.grid3}>
        {sortedUsuarios.map(u => (
          <Card key={u.id}>
            <div className={styles.cardHeader}>
              <div>
                <h3 className={styles.userName}>{u.nombre}</h3>
                <div className={styles.badgeRow}>
                  <span className={`${dv.badge} ${dv.badgeMuted}`}>{u.rol}</span>
                  <span className={`${dv.badge} ${u.tipo === TipoVendedor.EXTERNO ? dv.badgeWarning : dv.badgeInfo}`}>
                    {u.tipo}
                  </span>
                </div>
              </div>
              <div className={dv.actionGroup}>
                {(u.rol === Rol.REPARTIDOR || u.tipo === TipoVendedor.EXTERNO) && (
                  <Button variant="ghost" size="sm" onClick={() => setViewAccountUser(u)} title="Cuenta corriente" aria-label={`Cuenta corriente de ${u.nombre}`}>
                    <Wallet size={15} style={{ color: 'var(--color-success)' }} />
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={() => setEditingUsuario(u)} title="Editar usuario" aria-label={`Editar ${u.nombre}`}>
                  <Pencil size={15} />
                </Button>
              </div>
            </div>

            <div className={styles.metaBox}>
              <p className={styles.email}>{u.email}</p>
              {u.tipo === TipoVendedor.INTERNO && u.comisiones && u.comisiones.length > 0 && (
                <div className={styles.comisionesBox}>
                  <strong>Comisiones configuradas:</strong>
                  <ul className={styles.comisionesList}>
                    {u.comisiones.slice(0, 3).map((c, i) => {
                      const prodName = productos.find(p => p.id === c.productoId)?.nombre || 'Producto';
                      return <li key={i}>{prodName}: {formatCurrency(c.monto)}</li>;
                    })}
                    {u.comisiones.length > 3 && <li>... y {u.comisiones.length - 3} más</li>}
                  </ul>
                </div>
              )}
            </div>
          </Card>
        ))}
      </div>

      {editingUsuario && (
        <Modal isOpen={!!editingUsuario} onClose={() => setEditingUsuario(null)}>
          <UsuarioForm
            usuario={editingUsuario}
            productos={productos}
            clientes={clientes}
            onSave={handleSaveUsuario}
            onClose={() => setEditingUsuario(null)}
          />
        </Modal>
      )}

      {viewAccountUser && (
        <VendorAccountModal
          user={viewAccountUser}
          ventas={ventasVendedor}
          pagos={registrosPago}
          gastos={gastos}
          remitos={remitos}
          clientes={clientes}
          vendedores={usuarios}
          productos={productos}
          productosMap={productosMap}
          onClose={() => setViewAccountUser(null)}
          onSaveMovement={handleSaveMovement}
          onSaveRemito={async (r) => {
            if (r.id) await updateRemito(r);
            else await addRemito(r);
            showNotification('Compra de stock actualizada.', 'success');
          }}
          onDeletePayment={deleteRegistroPago}
          onDeleteSale={deleteVentaVendedor}
          onDeleteRemito={deleteRemito}
          registrosPago={registrosPago}
          causasRecambio={causasRecambio}
          facturas={facturas}
          onAddPagoToFactura={addPagoToFactura}
        />
      )}
    </div>
  );
};

export default UsuariosView;