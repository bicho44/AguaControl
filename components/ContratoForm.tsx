import React, { useState, useEffect, useMemo } from 'react';
import {
  Contrato,
  Cliente,
  Producto,
  Servicio,
  Sucursal,
  TipoServicio,
  TipoProducto,
  EstadoContrato,
  EstadoServicio,
  EstadoProducto,
} from '../types';
import SearchableSelect from './SearchableSelect';
import { Button, Input, Select } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';
import { getLocalDateString } from '../utils/dateUtils';

interface ContratoFormProps {
  contrato?: Partial<Contrato>;
  clientes: Cliente[];
  productos: Producto[];
  servicios: Servicio[];
  onSave: (contrato: Omit<Contrato, 'id'> | Contrato) => void;
  onClose: () => void;
  fixedClienteId?: string;
  overrideSucursales?: Sucursal[];
}

const ContratoForm: React.FC<ContratoFormProps> = ({
  contrato = {},
  clientes,
  productos,
  servicios,
  onSave,
  onClose,
  fixedClienteId,
  overrideSucursales,
}) => {
  const [formData, setFormData] = useState<Partial<Contrato>>({
    fechaInicio: getLocalDateString(),
    estado: EstadoContrato.ACTIVO,
    ...contrato,
  });
  const [sucursalesCliente, setSucursalesCliente] = useState<Sucursal[]>([]);

  useEffect(() => {
    if (overrideSucursales) {
      setSucursalesCliente([...overrideSucursales].sort((a, b) => a.nombre.localeCompare(b.nombre)));
    } else if (formData.clienteId) {
      const c = clientes.find(cli => cli.id === formData.clienteId);
      setSucursalesCliente([...(c?.sucursales || [])].sort((a, b) => a.nombre.localeCompare(b.nombre)));
    } else {
      setSucursalesCliente([]);
    }
  }, [formData.clienteId, clientes, overrideSucursales]);

  useEffect(() => {
    if (fixedClienteId && formData.clienteId !== fixedClienteId) {
      setFormData(prev => ({ ...prev, clienteId: fixedClienteId }));
    }
  }, [fixedClienteId, formData.clienteId]);

  useEffect(() => {
    if (formData.servicioId) {
      const servicioSeleccionado = servicios.find(s => s.id === formData.servicioId);
      if (servicioSeleccionado) {
        setFormData(prev => ({
          ...prev,
          tipo: servicioSeleccionado.tipo,
          productoId: servicioSeleccionado.productoId || prev.productoId,
          montoMensual: servicioSeleccionado.montoMensual ?? prev.montoMensual,
          productoConsumoId: servicioSeleccionado.productoConsumoId || prev.productoConsumoId,
          consumoIncluido: servicioSeleccionado.consumoIncluido ?? prev.consumoIncluido,
        }));
      }
    }
  }, [formData.servicioId, servicios]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    const isNumber = ['montoMensual', 'consumoIncluido'].includes(name);
    setFormData(prev => ({ ...prev, [name]: isNumber ? (value === '' ? undefined : Number(value)) : value }));
  };

  const handleSelectChange = (name: string, value: string) => {
    setFormData(prev => {
      const newState = { ...prev, [name]: value };
      if (name === 'clienteId' && !fixedClienteId) newState.sucursalId = '';
      return newState;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData as Contrato);
  };

  const clienteOptions = useMemo(() => clientes.map(c => ({
    value: c.id,
    label: c.nombre,
    searchTerms: [c.direccionFiscal, ...(c.sucursales || []).map(s => s.direccion), ...(c.telefonos || []).map(t => t.numero)].filter(Boolean).join(' '),
  })), [clientes]);

  const servicioOptions = useMemo(
    () => servicios.filter(s => s.estado === EstadoServicio.ACTIVO || s.id === formData.servicioId).map(s => ({ value: s.id, label: s.nombre })),
    [servicios, formData.servicioId]
  );

  const productosActivos = useMemo(() => productos.filter(p => p.estado === EstadoProducto.ACTIVO), [productos]);
  const equiposOptions = useMemo(() => productosActivos.filter(p => p.tipo === TipoProducto.EQUIPO).map(p => ({ value: p.id, label: p.nombre })), [productosActivos]);
  const consumoOptions = useMemo(() => productosActivos.filter(p => p.tipo === TipoProducto.RETORNABLE || p.tipo === TipoProducto.DESCARTABLE).map(p => ({ value: p.id, label: p.nombre })), [productosActivos]);

  const showEquipo = formData.tipo !== TipoServicio.SOLO_CONSUMO;
  const showMonto = formData.tipo === TipoServicio.ABONO_FIJO || formData.tipo === TipoServicio.ALQUILER_PURO;
  const showConsumo = formData.tipo === TipoServicio.ABONO_FIJO;

  return (
    <form onSubmit={handleSubmit} className={dv.form}>
      <h2 className={dv.title}>{formData.id ? 'Editar' : 'Nuevo'} contrato</h2>

      <SearchableSelect
        label="Servicio"
        options={servicioOptions}
        value={formData.servicioId || ''}
        onChange={(value) => handleSelectChange('servicioId', value)}
        placeholder="Seleccionar un servicio..."
      />

      <div className={dv.grid2}>
        {fixedClienteId ? (
          <Input label="Cliente" type="text" disabled value={clientes.find(c => c.id === fixedClienteId)?.nombre || 'Cliente actual'} />
        ) : (
          <SearchableSelect
            label="Cliente"
            options={clienteOptions}
            value={formData.clienteId || ''}
            onChange={(value) => handleSelectChange('clienteId', value)}
            placeholder="Seleccionar cliente"
          />
        )}
        <Select
          label="Sucursal (opcional)"
          name="sucursalId"
          value={formData.sucursalId || ''}
          onChange={handleChange}
          disabled={(!formData.clienteId && !fixedClienteId) || sucursalesCliente.length === 0}
          options={[
            { value: '', label: 'Casa Central / Sin especificar' },
            ...sucursalesCliente.map(s => ({ value: s.id, label: s.nombre })),
          ]}
        />
      </div>

      <div className={dv.grid2}>
        <Input label="Fecha de inicio" type="date" name="fechaInicio" value={formData.fechaInicio || ''} onChange={handleChange} required />
        <Select
          label="Estado"
          name="estado"
          value={formData.estado || ''}
          onChange={handleChange}
          required
          options={Object.values(EstadoContrato).map(e => ({ value: e, label: e }))}
        />
      </div>

      {showEquipo && (
        <div className={dv.grid2}>
          <SearchableSelect
            label="Equipo asociado"
            options={equiposOptions}
            value={formData.productoId || ''}
            onChange={(value) => handleSelectChange('productoId', value)}
            placeholder="Seleccionar equipo"
          />
          <Input
            label="Número de serie (opcional)"
            type="text"
            name="numeroSerie"
            placeholder="Ej: EQ-12345"
            value={formData.numeroSerie || ''}
            onChange={handleChange}
          />
        </div>
      )}

      {showMonto && (
        <Input
          label="Monto mensual fijo ($)"
          type="number"
          name="montoMensual"
          placeholder="5000"
          value={formData.montoMensual ?? ''}
          onChange={handleChange}
          required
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
            type="number"
            name="consumoIncluido"
            placeholder="4"
            value={formData.consumoIncluido ?? ''}
            onChange={handleChange}
            min="0"
          />
        </div>
      )}

      <div>
        <label htmlFor="condicionesEspeciales" className={dv.kpiLabel} style={{ display: 'block', marginBottom: 6 }}>
          Condiciones especiales (opcional)
        </label>
        <textarea
          id="condicionesEspeciales"
          name="condicionesEspeciales"
          value={formData.condicionesEspeciales || ''}
          onChange={handleChange}
          rows={3}
          className={dv.textarea}
          style={{ minHeight: '5rem', fontFamily: 'var(--font-sans)', fontSize: 'var(--text-sm)' }}
        />
      </div>

      <div className={dv.formFooter}>
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button variant="primary" type="submit">
          Guardar contrato <span className={dv.shortcut}>(Ctrl+Enter)</span>
        </Button>
      </div>
    </form>
  );
};

export default ContratoForm;