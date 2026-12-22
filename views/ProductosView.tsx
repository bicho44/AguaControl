import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Plus, Pencil, Archive, RotateCcw } from 'lucide-react';
import { Producto, TipoProducto, EstadoProducto } from '../types';
import { Button, Card, Input, Select } from '../src/shared/ui';
import { formatCurrency } from '../src/shared/utils';
import Modal from '../components/Modal';
import { useNotification } from '../context/NotificationContext';
import styles from './ProductosView.module.css';

interface ProductosViewProps {
  productos: Producto[];
  addProducto: (producto: Omit<Producto, 'id' | 'estado'>) => void;
  updateProducto: (producto: Producto) => void;
  deleteProducto: (productoId: string) => void;
  reactivarProducto: (productoId: string) => void;
}

const ProductoForm: React.FC<{
  producto: Partial<Producto>;
  onSave: (producto: Omit<Producto, 'id'> | Producto) => void;
  onClose: () => void;
}> = ({ producto, onSave, onClose }) => {
  const [formData, setFormData] = useState(producto);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    const isNum =
      name === 'litros' ||
      name === 'precio' ||
      name === 'precioReventa' ||
      name === 'stockPlanta' ||
      name === 'stockEnvases';
    setFormData((prev) => ({
      ...prev,
      [name]: isNum ? (value === '' ? undefined : Number(value)) : value,
    }));
  };

  const handleSubmit = useCallback(
    (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      onSave(formData as Producto);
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

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
      <div className={styles.grid3}>
        <Input
          label="Nombre del producto"
          name="nombre"
          value={formData.nombre || ''}
          onChange={handleChange}
          required
        />
        <Input
          label="Abreviatura"
          name="abreviatura"
          value={formData.abreviatura || ''}
          onChange={handleChange}
          placeholder="Ej: B20L"
        />
      </div>

      <div className={styles.grid2}>
        <Select
          label="Tipo"
          name="tipo"
          value={formData.tipo || ''}
          onChange={handleChange}
          options={Object.values(TipoProducto).map((t) => ({ value: t, label: t }))}
          required
        />
        <Input
          label="Capacidad (litros)"
          type="number"
          inputMode="decimal"
          name="litros"
          value={formData.litros ?? ''}
          onChange={handleChange}
          required
        />
      </div>

      <Card title="Precios sugeridos" compact>
        <div className={styles.grid2}>
          <Input
            label="Precio lista"
            type="number"
            inputMode="decimal"
            name="precio"
            value={formData.precio ?? ''}
            onChange={handleChange}
            step="0.01"
            required
          />
          <Input
            label="Precio reventa"
            type="number"
            inputMode="decimal"
            name="precioReventa"
            value={formData.precioReventa ?? ''}
            onChange={handleChange}
            step="0.01"
          />
        </div>
      </Card>

      <Card title="Stock en planta" compact>
        <div className={styles.grid2}>
          <Input
            label="Stock llenos"
            type="number"
            inputMode="numeric"
            name="stockPlanta"
            value={formData.stockPlanta ?? ''}
            onChange={handleChange}
          />
          {formData.tipo === TipoProducto.RETORNABLE && (
            <Input
              label="Stock envases vacíos"
              type="number"
              inputMode="numeric"
              name="stockEnvases"
              value={formData.stockEnvases ?? ''}
              onChange={handleChange}
            />
          )}
        </div>
      </Card>

      <div className={styles.colorRow}>
        <label htmlFor="producto-color" className={styles.colorLabel}>
          Color en gráficos
        </label>
        <input
          id="producto-color"
          type="color"
          name="color"
          value={formData.color || '#0284c7'}
          onChange={handleChange}
          className={styles.colorInput}
        />
      </div>

      <div className={styles.formFooter}>
        <Button variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
        <Button variant="primary" type="submit">
          <span>Guardar producto</span>
          <span className={styles.shortcut}>(Ctrl+Enter)</span>
        </Button>
      </div>
    </form>
  );
};

const FILTER_OPTIONS: Array<{ value: EstadoProducto | 'todos'; label: string }> = [
  { value: EstadoProducto.ACTIVO, label: 'Activos' },
  { value: EstadoProducto.INACTIVO, label: 'Inactivos' },
  { value: 'todos', label: 'Todos' },
];

const ProductosView: React.FC<ProductosViewProps> = ({
  productos,
  addProducto,
  updateProducto,
  deleteProducto,
  reactivarProducto,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProducto, setEditingProducto] = useState<Partial<Producto> | null>(null);
  const [statusFilter, setStatusFilter] = useState<EstadoProducto | 'todos'>(EstadoProducto.ACTIVO);
  const { showNotification } = useNotification();

  const handleSave = (p: Omit<Producto, 'id'> | Producto) => {
    try {
      if ('id' in p) updateProducto(p as Producto);
      else addProducto(p as Omit<Producto, 'id'>);
      showNotification('Producto guardado.', 'success');
      setIsModalOpen(false);
    } catch {
      showNotification('Error al guardar el producto.', 'error');
    }
  };

  const openNewModal = useCallback(() => {
    setEditingProducto({ estado: EstadoProducto.ACTIVO, color: '#0284c7' });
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

  const filteredProductos = useMemo(() => {
    const list = [...productos].sort((a, b) => a.nombre.localeCompare(b.nombre));
    return statusFilter === 'todos' ? list : list.filter((p) => p.estado === statusFilter);
  }, [productos, statusFilter]);

  return (
    <section className={styles.container} aria-label="Catálogo de productos">
      <div className={styles.toolbar}>
        <div className={styles.segmented} role="tablist" aria-label="Filtrar por estado">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={statusFilter === opt.value}
              onClick={() => setStatusFilter(opt.value)}
              className={`${styles.segButton} ${statusFilter === opt.value ? styles.segButtonActive : ''}`.trim()}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <Button onClick={openNewModal}>
          <Plus size={16} aria-hidden="true" />
          <span>Nuevo producto</span>
          <span className={styles.shortcut}>(Alt+N)</span>
        </Button>
      </div>

      <Card>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.swatchCell}>Color</th>
                <th>Nombre</th>
                <th className={styles.right}>Lista</th>
                <th className={styles.right}>Reventa</th>
                <th className={styles.right}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filteredProductos.map((p) => {
                const isInactive = p.estado === EstadoProducto.INACTIVO;
                return (
                  <tr key={p.id} className={isInactive ? styles.inactiveRow : undefined}>
                    <td className={styles.swatchCell}>
                      <div
                        className={styles.swatch}
                        style={{ backgroundColor: p.color || '#cbd5e1' }}
                        aria-hidden="true"
                      />
                    </td>
                    <td className={styles.name}>{p.nombre}</td>
                    <td className={styles.price}>{formatCurrency(p.precio)}</td>
                    <td className={`${styles.price} ${styles.priceResale}`}>
                      {formatCurrency(p.precioReventa || 0)}
                    </td>
                    <td className={styles.right}>
                      <div className={styles.actionGroup}>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Editar ${p.nombre}`}
                          onClick={() => {
                            setEditingProducto(p);
                            setIsModalOpen(true);
                          }}
                        >
                          <Pencil size={14} aria-hidden="true" />
                        </Button>
                        {isInactive ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Reactivar ${p.nombre}`}
                            onClick={() => reactivarProducto(p.id)}
                          >
                            <RotateCcw size={14} aria-hidden="true" />
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Desactivar ${p.nombre}`}
                            onClick={() => deleteProducto(p.id)}
                          >
                            <Archive size={14} aria-hidden="true" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredProductos.length === 0 && (
                <tr>
                  <td colSpan={5} className={styles.empty}>
                    No hay productos para el filtro seleccionado.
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
          title={editingProducto && 'id' in editingProducto ? 'Editar Producto' : 'Nuevo Producto'}
        >
          <ProductoForm
            producto={editingProducto || {}}
            onSave={handleSave}
            onClose={() => setIsModalOpen(false)}
          />
        </Modal>
      )}
    </section>
  );
};

export default ProductosView;