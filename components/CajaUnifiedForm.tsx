import React, { useState } from 'react';
import { getLocalDateString } from '../utils/dateUtils';
import { ShoppingCart, ArrowDownCircle } from 'lucide-react';
import { Usuario, Cliente, Producto, MetodoPago, Remito, RegistroPago, CausaRecambio } from '../types';
import RemitoForm from './RemitoForm';
import { Button, Input, Select } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';
import SearchableSelect from './SearchableSelect';
import MarkdownEditor from './ui/MarkdownEditor';

interface CajaUnifiedFormProps {
  clientes: Cliente[];
  vendedores: Usuario[];
  productos: Producto[];
  currentUser: Usuario;
  remitos: Remito[];
  registrosPago: RegistroPago[];
  causasRecambio: CausaRecambio[];
  onSaveRemito: (remito: any, preventClose?: boolean) => Promise<void>;
  onSaveGasto: (gasto: any) => Promise<void>;
  onAddCliente: (cliente: any) => Promise<string>;
  onClose: () => void;
  initialType?: 'VENTA' | 'GASTO';
}

const CajaUnifiedForm: React.FC<CajaUnifiedFormProps> = ({
  clientes,
  vendedores,
  productos,
  currentUser,
  remitos,
  registrosPago,
  causasRecambio,
  onSaveRemito,
  onSaveGasto,
  onAddCliente,
  onClose,
  initialType = 'VENTA',
}) => {
  const [mode, setMode] = useState<'VENTA' | 'GASTO'>(initialType === 'GASTO' ? 'GASTO' : 'VENTA');
  const [remitoInstanceId, setRemitoInstanceId] = useState(0);
  const [remitoData, setRemitoData] = useState({
    fecha: getLocalDateString(),
    puntoVenta: '999',
    numero: '',
    vendedorId: currentUser.id,
    esVentaMostrador: true,
    movimientos: [{ productoId: '', entregados: 0, recibidos: 0 }],
    pagos: [],
  });

  const handleSaveLoopRemito = async (data: any) => {
    await onSaveRemito(data, true);
    setRemitoData(prev => ({
      ...prev,
      fecha: data.fecha,
      puntoVenta: data.puntoVenta,
      numero: '',
      vendedorId: data.vendedorId,
    }));
    setRemitoInstanceId(prev => prev + 1);
  };

  const [gastoData, setGastoData] = useState({
    fecha: getLocalDateString(),
    concepto: '',
    monto: 0,
    metodo: MetodoPago.EFECTIVO,
    vendedorId: '',
    observaciones: '',
  });

  const handleSaveGasto = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await onSaveGasto({
        fecha: gastoData.fecha,
        concepto: gastoData.concepto,
        pagos: [{ monto: gastoData.monto, metodo: gastoData.metodo }],
        vendedorId: gastoData.vendedorId || undefined,
        observaciones: gastoData.observaciones,
      });
      onClose();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className={dv.container}>
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <div className={dv.segmented} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'VENTA'}
            onClick={() => setMode('VENTA')}
            className={`${dv.segButton} ${mode === 'VENTA' ? dv.segButtonActive : ''}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <ShoppingCart size={14} /> Venta / Cobro
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'GASTO'}
            onClick={() => setMode('GASTO')}
            className={`${dv.segButton} ${mode === 'GASTO' ? dv.segButtonActive : ''}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <ArrowDownCircle size={14} /> Gasto
          </button>
        </div>
      </div>

      {mode === 'VENTA' ? (
        <RemitoForm
          key={`remito-loop-${remitoInstanceId}`}
          remito={remitoData}
          clientes={clientes}
          vendedores={vendedores}
          productos={productos}
          currentUser={currentUser}
          remitos={remitos}
          registrosPago={registrosPago}
          causasRecambio={causasRecambio}
          onSave={handleSaveLoopRemito}
          onAddCliente={onAddCliente}
          onClose={onClose}
        />
      ) : (
        <form onSubmit={handleSaveGasto} className={dv.form}>
          <div className={dv.grid2}>
            <Input
              label="Fecha"
              type="date"
              value={gastoData.fecha}
              onChange={e => setGastoData({ ...gastoData, fecha: e.target.value })}
              required
            />
            <Input
              label="Concepto"
              placeholder="Ej: Materiales, Viáticos..."
              value={gastoData.concepto}
              onChange={e => setGastoData({ ...gastoData, concepto: e.target.value })}
              required
            />
            <Input
              label="Monto"
              type="number"
              value={gastoData.monto}
              onChange={e => setGastoData({ ...gastoData, monto: Number(e.target.value) })}
              required
            />
            <Select
              label="Método de pago"
              value={gastoData.metodo}
              onChange={e => setGastoData({ ...gastoData, metodo: e.target.value as MetodoPago })}
              options={Object.values(MetodoPago).map(m => ({ value: m, label: m }))}
            />
          </div>

          <div>
            <SearchableSelect
              label="Asignar a usuario (opcional)"
              placeholder="Seleccionar usuario"
              options={vendedores.map(v => ({ value: v.id, label: v.nombre }))}
              value={gastoData.vendedorId}
              onChange={v => setGastoData({ ...gastoData, vendedorId: v })}
            />
            <p className={dv.mutedCell} style={{ margin: '4px 0 0' }}>
              Si se asigna a un usuario, afectará su cuenta corriente.
            </p>
          </div>

          <div style={{ paddingTop: 'var(--space-3)', borderTop: '1px solid var(--color-border)' }}>
            <MarkdownEditor
              value={gastoData.observaciones}
              onChange={val => setGastoData({ ...gastoData, observaciones: val })}
              placeholder="Ej: Detalles del gasto, motivo, etc..."
            />
          </div>

          <div className={dv.formFooter}>
            <Button variant="secondary" onClick={onClose} type="button">Cancelar</Button>
            <Button variant="primary" type="submit">Registrar gasto</Button>
          </div>
        </form>
      )}
    </div>
  );
};

export default CajaUnifiedForm;
