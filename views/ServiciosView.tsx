import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { Plus, Pencil, Archive, RotateCcw, AlertTriangle } from 'lucide-react';
import { Servicio, Producto, TipoServicio, TipoProducto, EstadoServicio, EstadoProducto } from '../types';
import { Button, Card, Input, Select } from '../src/shared/ui';
import { formatCurrency } from '../src/shared/utils';
import dv from '../src/shared/ui/DataView.module.css';
import Modal from '../components/Modal';
import { useNotification } from '../context/NotificationContext';
import SearchableSelect from '../components/SearchableSelect';

interface ServiciosViewProps {
  servicios: Servicio[];
  productos: Producto[];
  addServicio: (servicio: Omit<Servicio, 'id' | 'estado'>) => void;
  updateServicio: (servicio: Servicio) => void;
  deleteServicio: (servicioId: string) => void;
  reactivarServicio: (servicioId: string) => void;
}

const ServicioForm: React.FC<{
  servicio: Partial<Servicio>;
  productos: Producto[];
  onSave: (servicio: Omit<Servicio, 'id'> | Servicio) => void;
  onClose: () => void;
}> = ({ servicio, productos, onSave, onClose }) => {
  const [formData, setFormData] = useState<Partial<Servicio>>(servicio);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    const isNumber = ['montoMensual', 'consumoIncluido'].includes(name);
    setFormData((prev) => ({
      ...prev,
      [name]: isNumber ? (value === '' ? undefined : Number(value)) : value,
    }));
  };

  const handleSelectChange = (name: string, value: string) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = useCallback(
    (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      onSave(formData as Servicio);
    },
    [formData, onSave]
  );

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

  const productosActivos = useMemo(
    () => productos.filter((p) => p.estado === EstadoProducto.ACTIVO),
    [productos]
  );
  const equiposOptions = useMemo(
    () => productosActivos.filter((p) => p.tipo === TipoProducto.EQUIPO).map((p) => ({ value: p.id, label: p.nombre })),
    [productosActivos]
  );
  const consumoOptions = useMemo(
    () =>
      productosActivos
        .filter((p) => p.tipo === TipoProducto.RETORNABLE || p.tipo === TipoProducto.DESCARTABLE)
        .map((p) => ({ value: p.id, label: p.nombre })),
    [productosActivos]
  );

  const showEquipo = formData.tipo !== TipoServicio.SOLO_CONSUMO;
  const showMonto =
    formData.tipo === TipoServicio.ABONO_FIJO || formData.tipo === TipoServicio.ALQUILER_PURO;
  const showConsumo = formData.tipo === TipoServicio.ABONO_FIJO;

  return (
    <form onSubmit={handleSubmit} className={dv.form}>
      <Input
        label="Nombre del servicio"
        id="nombre"
        type="text"
        name="nombre"
        placeholder="Ej: Abono 4 Bidones"
        value={formData.nombre || ''}
        onChange={handleChange}
        required
      />

      <Select
        label="Tipo de servicio"
        id="tipo"
        name="tipo"
        value={formData.tipo || ''}
        onChange={handleChange}
        required
        options={[
          { value: '', label: 'Seleccionar tipo' },
          ...Object.values(TipoServicio).map((t) => ({ value: t, label: t })),
        ]}
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
        <label htmlFor="descripcion" className={dv.kpiLabel} style={{ margin: 0 }}>
          Descripción (opcional)
        </label>
        <textarea
          id="descripcion"
          name="descripcion"
          placeholder="Detalles del servicio..."
          value={formData.descripcion || ''}
          onChange={handleChange}
          rows={2}
          className={dv.textarea}
          style={{ minHeight: '4.5rem', fontFamily: 'var(--font-sans)' }}
        />
      </div>

      <Card title="Valores por defecto" compact>
        <div className={dv.form}>
          {showEquipo && (
            <SearchableSelect
              label="Equipo por defecto"
              options={equiposOptions}
              value={formData.productoId || ''}
              onChange={(value) => handleSelectChange('productoId', value)}
              placeholder="Seleccionar equipo"
            />
          )}

          {showMonto && (
            <Input
              label="Monto mensual por defecto ($)"
              id="montoMensual"
              type="number"
              inputMode="decimal"
              name="montoMensual"
              placeholder="5000"
              value={formData.montoMensual ?? ''}
              onChange={handleChange}
              min="0"
              step="0.01"
            />
          )}

          {showConsumo && (
            <div className={dv.grid2}>
              <SearchableSelect
                label="Producto de consumo"
                options={consumoOptions}
                value={formData.productoConsumoId || ''}
                onChange={(value) => handleSelectChange('productoConsumoId', value)}
                placeholder="Seleccionar producto"
              />
              <Input
                label="Cantidad incluida"
                id="consumoIncluido"
                type="number"
                inputMode="numeric"
                name="consumoIncluido"
                placeholder="4"
                value={formData.consumoIncluido ?? ''}
                onChange={handleChange}
                min="0"
              />
            </div>
          )}
        </div>
      </Card>

      <div className={dv.formFooter}>
        <Button variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
        <Button variant="primary" type="submit">
          <span>Guardar servicio</span>
          <span className={dv.shortcut}>(Ctrl+Enter)</span>
        </Button>
      </div>
    </form>
  );
};

const FILTER_OPTIONS: Array<{ value: EstadoServicio | 'todos'; label: string }> = [
  { value: EstadoServicio.ACTIVO, label: 'Activos' },
  { value: EstadoServicio.INACTIVO, label: 'Inactivos' },
  { value: 'todos', label: 'Todos' },
];

const ServiciosView: React.FC<ServiciosViewProps> = ({
  servicios,
  productos,
  addServicio,
  updateServicio,
  deleteServicio,
  reactivarServicio,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingServicio, setEditingServicio] = useState<Partial<Servicio> | null>(null);
  const [servicioParaBaja, setServicioParaBaja] = useState<Servicio | null>(null);
  const [statusFilter, setStatusFilter] = useState<EstadoServicio | 'todos'>(EstadoServicio.ACTIVO);
  const { showNotification } = useNotification();

  const handleSave = (servicio: Omit<Servicio, 'id'> | Servicio) => {
    try {
      if ('id' in servicio && servicio.id) {
        updateServicio(servicio as Servicio);
        showNotification('Servicio actualizado con éxito.', 'success');
      } else {
        addServicio(servicio as Omit<Servicio, 'id' | 'estado'>);
        showNotification('Servicio creado con éxito.', 'success');
      }
      setIsModalOpen(false);
    } catch (e) {
      showNotification('Error al guardar el servicio.', 'error');
      console.error(e);
    }
  };

  const handleBajaConfirm = () => {
    if (!servicioParaBaja) return;
    try {
      deleteServicio(servicioParaBaja.id);
      showNotification('Servicio dado de baja con éxito.', 'success');
    } catch (e) {
      showNotification(e instanceof Error ? e.message : 'Error al dar de baja el servicio.', 'error');
    }
    setServicioParaBaja(null);
  };

  const openNewModal = useCallback(() => {
    setEditingServicio({ tipo: TipoServicio.COMODATO, estado: EstadoServicio.ACTIVO });
    setIsModalOpen(true);
  }, []);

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

  const filteredServicios = useMemo(() => {
    const list = [...servicios].sort((a, b) => a.nombre.localeCompare(b.nombre));
    return statusFilter === 'todos' ? list : list.filter((s) => s.estado === statusFilter);
  }, [servicios, statusFilter]);

  return (
    <section className={dv.container} aria-label="Catálogo de servicios">
      <div className={dv.toolbar}>
        <div className={dv.segmented} role="tablist" aria-label="Filtrar por estado">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={statusFilter === opt.value}
              onClick={() => setStatusFilter(opt.value)}
              className={`${dv.segButton} ${statusFilter === opt.value ? dv.segButtonActive : ''}`.trim()}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <Button onClick={openNewModal}>
          <Plus size={16} aria-hidden="true" />
          <span>Nuevo servicio</span>
          <span className={dv.shortcut}>(Alt+N)</span>
        </Button>
      </div>

      <Card>
        <div className={dv.tableWrap}>
          <table className={dv.table}>
            <thead>
              <tr>
                <th>Nombre del servicio</th>
                <th>Tipo</th>
                <th className={dv.right}>Monto por defecto</th>
                <th>Estado</th>
                <th className={dv.right}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filteredServicios.map((servicio) => {
                const isInactive = servicio.estado === EstadoServicio.INACTIVO;
                return (
                  <tr key={servicio.id} className={isInactive ? dv.inactiveRow : undefined}>
                    <td className={dv.primaryCell}>{servicio.nombre}</td>
                    <td>{servicio.tipo}</td>
                    <td className={dv.num}>
                      {servicio.montoMensual ? formatCurrency(servicio.montoMensual) : 'N/A'}
                    </td>
                    <td>
                      <span className={`${dv.badge} ${isInactive ? dv.badgeMuted : dv.badgeSuccess}`}>
                        {servicio.estado}
                      </span>
                    </td>
                    <td className={dv.right}>
                      <div className={dv.actionGroup}>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Editar ${servicio.nombre}`}
                          onClick={() => {
                            setEditingServicio(servicio);
                            setIsModalOpen(true);
                          }}
                        >
                          <Pencil size={14} aria-hidden="true" />
                        </Button>
                        {isInactive ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Reactivar ${servicio.nombre}`}
                            onClick={() => {
                              reactivarServicio(servicio.id);
                              showNotification('Servicio reactivado.', 'success');
                            }}
                          >
                            <RotateCcw size={14} aria-hidden="true" />
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Dar de baja ${servicio.nombre}`}
                            onClick={() => setServicioParaBaja(servicio)}
                          >
                            <Archive size={14} aria-hidden="true" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredServicios.length === 0 && (
                <tr>
                  <td colSpan={5} className={dv.empty}>
                    No hay servicios que coincidan con el filtro.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {isModalOpen && (
        <Modal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title={editingServicio?.id ? 'Editar servicio' : 'Nuevo servicio'}
        >
          <ServicioForm
            servicio={editingServicio || {}}
            productos={productos}
            onSave={handleSave}
            onClose={() => setIsModalOpen(false)}
          />
        </Modal>
      )}

      {servicioParaBaja && (
        <Modal
          isOpen={!!servicioParaBaja}
          onClose={() => setServicioParaBaja(null)}
          title="Confirmar baja de servicio"
        >
          <div className={dv.form}>
            <div className={`${dv.banner} ${dv.bannerDanger}`}>
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
              <span>
                ¿Seguro que querés dar de baja el servicio <strong>“{servicioParaBaja.nombre}”</strong>? Pasará a estado Inactivo y no podrá usarse en nuevos contratos.
              </span>
            </div>
            <div className={dv.formFooter}>
              <Button variant="secondary" onClick={() => setServicioParaBaja(null)}>
                Cancelar
              </Button>
              <Button variant="danger" onClick={handleBajaConfirm}>
                Sí, dar de baja
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
};

export default ServiciosView;