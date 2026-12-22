import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { BarChart3, ClipboardCheck, Plus, Trash2, Zap } from 'lucide-react';
import {
  PlanillaDiaria,
  Usuario,
  Producto,
  EstadoPlanilla,
  Rol,
  ItemStock,
  TipoVendedor,
  Remito,
  ItemDevolucion,
  TipoProducto,
  MovimientoStockPlanta,
  VentaVendedor,
  CierrePlanta,
  EstadoProducto,
} from '../types';
import Modal from '../components/Modal';
import { useNotification } from '../context/NotificationContext';
import { Button, Card, Input, Select } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';
import styles from './GestionStockView.module.css';
import { getLocalDateString, formatDate } from '../utils/dateUtils';
import SearchableSelect from '../components/SearchableSelect';

interface GestionStockViewProps {
  planillas: PlanillaDiaria[];
  movimientosPlanta: MovimientoStockPlanta[];
  cierresPlanta: CierrePlanta[];
  usuarios: Usuario[];
  productos: Producto[];
  remitos: Remito[];
  ventasVendedor: VentaVendedor[];
  addPlanilla: (planilla: Omit<PlanillaDiaria, 'id'>) => void;
  updatePlanilla: (planilla: PlanillaDiaria) => void;
  deletePlanilla: (id: string) => void;
  addMovimientoPlanta: (mov: Omit<MovimientoStockPlanta, 'id'>) => Promise<string>;
  addCierrePlanta: (cierre: Omit<CierrePlanta, 'id'>) => Promise<string>;
}

const PlanillaForm: React.FC<{
  usuarios: Usuario[];
  productos: Producto[];
  planillas: PlanillaDiaria[];
  onSave: (data: Omit<PlanillaDiaria, 'id'>) => void;
  onClose: () => void;
}> = ({ usuarios, productos, planillas, onSave, onClose }) => {
  const [repartidorId, setRepartidorId] = useState('');
  const [fecha, setFecha] = useState(getLocalDateString());
  const [items, setItems] = useState<ItemStock[]>([{ productoId: '', cantidad: 0 }]);

  const repartidores = useMemo(
    () => usuarios.filter(u => u.rol === Rol.REPARTIDOR && u.tipo === TipoVendedor.INTERNO),
    [usuarios]
  );
  const productosOptions = useMemo(
    () => productos.filter(p => p.estado !== EstadoProducto.INACTIVO).map(p => ({ value: p.id, label: p.nombre })),
    [productos]
  );

  const handleLoadLast = useCallback(() => {
    if (!repartidorId) return;
    const lastPlanilla = [...planillas]
      .sort((a, b) => new Date(b.fecha + 'T00:00:00').getTime() - new Date(a.fecha + 'T00:00:00').getTime())
      .find(p => p.repartidorId === repartidorId);

    if (lastPlanilla) {
      setItems(lastPlanilla.cargaInicial.map(i => ({ ...i })));
    }
  }, [repartidorId, planillas]);

  const updateItem = (index: number, field: keyof ItemStock, value: any) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    setItems(newItems);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const itemsValidos = items.filter(i => i.productoId && i.cantidad > 0);
    if (!repartidorId || itemsValidos.length === 0) return;

    onSave({
      fecha,
      repartidorId,
      estado: EstadoPlanilla.ABIERTA,
      cargaInicial: itemsValidos,
    });
  };

  return (
    <form onSubmit={handleSubmit} className={dv.form}>
      <div>
        <h2 className={dv.title}>Abrir reparto</h2>
        <p className={dv.subtitle}>Carga inicial de camión</p>
      </div>

      <div className={dv.grid2}>
        <Select
          label="Repartidor"
          value={repartidorId}
          onChange={(e) => setRepartidorId(e.target.value)}
          options={[
            { value: '', label: 'Seleccione...' },
            ...repartidores.map(r => ({ value: r.id, label: r.nombre })),
          ]}
          required
        />
        <Input label="Fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required />
      </div>

      <div className={dv.form} style={{ gap: 'var(--space-2)' }}>
        <div className={styles.sectionHeader}>
          <span className={dv.kpiLabel} style={{ margin: 0 }}>Productos a cargar</span>
          {repartidorId && (
            <Button type="button" variant="ghost" size="sm" onClick={handleLoadLast}>
              <Zap size={13} /> Cargar último reparto
            </Button>
          )}
        </div>

        {items.map((item, index) => (
          <div key={index} className={styles.itemRow}>
            <SearchableSelect
              options={productosOptions}
              value={item.productoId}
              onChange={(v) => updateItem(index, 'productoId', v)}
              placeholder="Seleccionar producto"
            />
            <Input
              type="number"
              value={item.cantidad || ''}
              onChange={(e) => updateItem(index, 'cantidad', parseInt(e.target.value) || 0)}
              placeholder="Cant."
            />
            <Button variant="danger" size="sm" onClick={() => setItems(items.filter((_, i) => i !== index))} aria-label="Quitar">
              <Trash2 size={14} />
            </Button>
          </div>
        ))}
        <Button variant="secondary" size="sm" onClick={() => setItems([...items, { productoId: '', cantidad: 0 }])}>
          <Plus size={14} /> Agregar producto
        </Button>
      </div>

      <div className={dv.formFooter}>
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button type="submit">Abrir reparto</Button>
      </div>
    </form>
  );
};

const RecargaModal: React.FC<{
  productos: Producto[];
  onSave: (itemsCarga: ItemStock[], itemsDescarga: ItemStock[]) => void;
  onClose: () => void;
}> = ({ productos, onSave, onClose }) => {
  const [itemsCarga, setItemsCarga] = useState<ItemStock[]>([{ productoId: '', cantidad: 0 }]);
  const [itemsDescarga, setItemsDescarga] = useState<ItemStock[]>([{ productoId: '', cantidad: 0 }]);

  const productosOptions = useMemo(
    () => productos.filter(p => p.estado !== EstadoProducto.INACTIVO).map(p => ({ value: p.id, label: p.nombre })),
    [productos]
  );

  const handleSave = () => {
    const cargaValida = itemsCarga.filter(i => i.productoId && i.cantidad > 0);
    const descargaValida = itemsDescarga.filter(i => i.productoId && i.cantidad > 0);
    if (cargaValida.length === 0 && descargaValida.length === 0) return;
    onSave(cargaValida, descargaValida);
  };

  return (
    <div className={dv.form}>
      <div>
        <h2 className={dv.title}>Registrar recarga</h2>
        <p className={dv.subtitle}>Movimiento intermedio de stock</p>
      </div>

      <div className={dv.grid2}>
        <div className={styles.detailBox}>
          <p className={dv.kpiLabel} style={{ margin: 0 }}>Carga (sale de planta)</p>
          {itemsCarga.map((item, index) => (
            <div key={index} className={styles.itemRow}>
              <SearchableSelect
                options={productosOptions}
                value={item.productoId}
                onChange={(v) => {
                  const next = [...itemsCarga];
                  next[index] = { ...next[index], productoId: v };
                  setItemsCarga(next);
                }}
                placeholder="Producto"
              />
              <Input
                type="number"
                value={item.cantidad || ''}
                onChange={(e) => {
                  const next = [...itemsCarga];
                  next[index] = { ...next[index], cantidad: parseInt(e.target.value) || 0 };
                  setItemsCarga(next);
                }}
              />
              <Button variant="ghost" size="sm" onClick={() => setItemsCarga(itemsCarga.filter((_, i) => i !== index))}>
                <Trash2 size={14} style={{ color: 'var(--color-danger)' }} />
              </Button>
            </div>
          ))}
          <Button variant="secondary" size="sm" onClick={() => setItemsCarga([...itemsCarga, { productoId: '', cantidad: 0 }])}>
            <Plus size={14} /> Agregar carga
          </Button>
        </div>

        <div className={styles.detailBox}>
          <p className={dv.kpiLabel} style={{ margin: 0 }}>Descarga (entra a planta)</p>
          {itemsDescarga.map((item, index) => (
            <div key={index} className={styles.itemRow}>
              <SearchableSelect
                options={productosOptions}
                value={item.productoId}
                onChange={(v) => {
                  const next = [...itemsDescarga];
                  next[index] = { ...next[index], productoId: v };
                  setItemsDescarga(next);
                }}
                placeholder="Producto"
              />
              <Input
                type="number"
                value={item.cantidad || ''}
                onChange={(e) => {
                  const next = [...itemsDescarga];
                  next[index] = { ...next[index], cantidad: parseInt(e.target.value) || 0 };
                  setItemsDescarga(next);
                }}
              />
              <Button variant="ghost" size="sm" onClick={() => setItemsDescarga(itemsDescarga.filter((_, i) => i !== index))}>
                <Trash2 size={14} style={{ color: 'var(--color-danger)' }} />
              </Button>
            </div>
          ))}
          <Button variant="secondary" size="sm" onClick={() => setItemsDescarga([...itemsDescarga, { productoId: '', cantidad: 0 }])}>
            <Plus size={14} /> Agregar descarga
          </Button>
        </div>
      </div>

      <div className={dv.formFooter}>
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button onClick={handleSave}>Guardar recarga</Button>
      </div>
    </div>
  );
};

const CierrePlanillaModal: React.FC<{
  planilla: PlanillaDiaria;
  productos: Producto[];
  onConfirm: (devolucion: ItemDevolucion[]) => void;
  onClose: () => void;
}> = ({ planilla, productos, onConfirm, onClose }) => {
  const [devolucion, setDevolucion] = useState<ItemDevolucion[]>([]);

  useEffect(() => {
    const productosSalidos = new Set<string>();
    planilla.cargaInicial.forEach(i => productosSalidos.add(i.productoId));
    planilla.recargas?.forEach(r => r.items.forEach(i => productosSalidos.add(i.productoId)));

    setDevolucion(Array.from(productosSalidos).map(id => ({
      productoId: id,
      cantidadLlenos: 0,
      cantidadVacios: 0,
    })));
  }, [planilla]);

  const handleItemChange = (index: number, field: keyof ItemDevolucion, value: number) => {
    const newDev = [...devolucion];
    newDev[index] = { ...newDev[index], [field]: value };
    setDevolucion(newDev);
  };

  return (
    <div className={dv.form}>
      <div>
        <h2 className={dv.title}>Cierre de reparto</h2>
        <p className={dv.subtitle}>Registrá lo que el repartidor trae de vuelta a planta.</p>
      </div>

      <div className={dv.tableWrap} style={{ margin: 0 }}>
        <table className={dv.table}>
          <thead>
            <tr>
              <th>Producto</th>
              <th className={dv.right}>Salió</th>
              <th className={dv.center}>Volvió (lleno)</th>
              <th className={dv.right}>Entregado</th>
              <th className={dv.center}>Vacíos</th>
            </tr>
          </thead>
          <tbody>
            {devolucion.map((item, idx) => {
              const pId = item.productoId;
              let salio = planilla.cargaInicial.find(i => i.productoId === pId)?.cantidad || 0;
              planilla.recargas?.forEach(r => {
                salio += r.items.find(i => i.productoId === pId)?.cantidad || 0;
              });
              const entregado = salio - item.cantidadLlenos;

              return (
                <tr key={item.productoId}>
                  <td className={dv.primaryCell}>{productos.find(p => p.id === item.productoId)?.nombre}</td>
                  <td className={`${dv.num} ${dv.mono}`}>{salio}</td>
                  <td className={dv.center}>
                    <div className={styles.numInput}>
                      <Input
                        type="number"
                        value={item.cantidadLlenos || ''}
                        onChange={e => handleItemChange(idx, 'cantidadLlenos', parseInt(e.target.value) || 0)}
                        placeholder="0"
                      />
                    </div>
                  </td>
                  <td className={dv.num}>{entregado}</td>
                  <td className={dv.center}>
                    <div className={styles.numInput}>
                      <Input
                        type="number"
                        value={item.cantidadVacios || ''}
                        onChange={e => handleItemChange(idx, 'cantidadVacios', parseInt(e.target.value) || 0)}
                        placeholder="0"
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className={dv.formFooter}>
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button onClick={() => onConfirm(devolucion)}>Confirmar cierre</Button>
      </div>
    </div>
  );
};

const GestionStockView: React.FC<GestionStockViewProps> = ({
  planillas,
  movimientosPlanta,
  cierresPlanta,
  usuarios,
  productos,
  remitos,
  ventasVendedor,
  addPlanilla,
  updatePlanilla,
  deletePlanilla,
  addMovimientoPlanta,
  addCierrePlanta,
}) => {
  const { showNotification } = useNotification();
  const [selectedDate, setSelectedDate] = useState(getLocalDateString());
  const [isNewPlanillaOpen, setIsNewPlanillaOpen] = useState(false);
  const [selectedPlanilla, setSelectedPlanilla] = useState<PlanillaDiaria | null>(null);
  const [isClosingPlanilla, setIsClosingPlanilla] = useState<PlanillaDiaria | null>(null);
  const [isRecargaOpen, setIsRecargaOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{ title: string; message: string; onConfirm: () => void } | null>(null);

  const [physicalStock, setPhysicalStock] = useState<Record<string, number>>({});
  const [productionInput, setProductionInput] = useState<Record<string, number>>({});
  const [isSavingCierre, setIsSavingCierre] = useState(false);

  const productosMap = useMemo(() => new Map(productos.map(p => [p.id, p])), [productos]);
  const usuariosMap = useMemo(() => new Map(usuarios.map(u => [u.id, u])), [usuarios]);

  const planillasDelDia = useMemo(() => planillas.filter(p => p.fecha === selectedDate), [planillas, selectedDate]);
  const repartosActivos = useMemo(() => planillasDelDia.filter(p => p.estado === EstadoPlanilla.ABIERTA), [planillasDelDia]);
  const repartosCerrados = useMemo(() => planillasDelDia.filter(p => p.estado === EstadoPlanilla.CERRADA), [planillasDelDia]);

  const confirmClosePlanilla = (devolucion: ItemDevolucion[]) => {
    if (!isClosingPlanilla) return;
    updatePlanilla({
      ...isClosingPlanilla,
      estado: EstadoPlanilla.CERRADA,
      devolucion,
      observaciones: '',
    });
    setIsClosingPlanilla(null);
    showNotification('Reparto cerrado correctamente', 'success');
  };

  const balanceData = useMemo(() => {
    const date = selectedDate;
    const prevDateObj = new Date(date + 'T00:00:00');
    prevDateObj.setDate(prevDateObj.getDate() - 1);
    const prevDate = getLocalDateString(prevDateObj);

    const lastCierre = cierresPlanta.find(c => c.fecha === prevDate);
    const planillasDia = planillas.filter(p => p.fecha === date);
    const ventasDia = ventasVendedor.filter(v => v.fecha === date && !v.clienteId);
    const movsDia = movimientosPlanta.filter(m => m.fecha === date);

    return productos.filter(p => p.tipo !== TipoProducto.EQUIPO).map(p => {
      const stockInicialLlenos = lastCierre?.saldos.find(s => s.productoId === p.id)?.cantidadFisica ?? (p.stockPlanta || 0);
      const produccionHistorica = movsDia
        .filter(m => m.productoId === p.id && m.tipo === 'entrada' && !m.esEnvase && m.concepto.toLowerCase().includes('producción'))
        .reduce((sum, m) => sum + m.cantidad, 0);

      let salidasInternasLlenos = 0;
      planillasDia.forEach(pl => {
        salidasInternasLlenos += pl.cargaInicial.find(i => i.productoId === p.id)?.cantidad || 0;
        pl.recargas?.forEach(rec => {
          salidasInternasLlenos += rec.items.find(i => i.productoId === p.id)?.cantidad || 0;
        });
        if (pl.estado === EstadoPlanilla.CERRADA) {
          salidasInternasLlenos -= pl.devolucion?.find(d => d.productoId === p.id)?.cantidadLlenos || 0;
        }
      });

      const salidasExternasLlenos = ventasDia.reduce((sum, v) => sum + (v.movimientos.find(m => m.productoId === p.id)?.cantidad || 0), 0);
      const prodNueva = productionInput[p.id] || 0;
      const teoricoLlenos = stockInicialLlenos + produccionHistorica + prodNueva - salidasInternasLlenos - salidasExternasLlenos;

      const stockInicialVacios = p.stockEnvases || 0;
      const consumoProduccion = produccionHistorica + prodNueva;

      let recuperosInternosVacios = 0;
      planillasDia.forEach(pl => {
        pl.recargas?.forEach(rec => {
          recuperosInternosVacios += rec.vaciosDescargados?.find(i => i.productoId === p.id)?.cantidad || 0;
        });
        if (pl.estado === EstadoPlanilla.CERRADA) {
          recuperosInternosVacios += pl.devolucion?.find(d => d.productoId === p.id)?.cantidadVacios || 0;
        }
      });

      const recuperosExternosVacios = ventasDia.reduce((sum, v) => sum + (v.movimientos.find(m => m.productoId === p.id)?.recibidos || 0), 0);
      const teoricoVacios = stockInicialVacios - consumoProduccion + recuperosInternosVacios + recuperosExternosVacios;

      return {
        producto: p,
        llenos: {
          inicial: stockInicialLlenos,
          produccionHistorica,
          produccionNueva: prodNueva,
          salidasInternas: salidasInternasLlenos,
          salidasExternas: salidasExternasLlenos,
          teorico: teoricoLlenos,
        },
        vacios: {
          inicial: stockInicialVacios,
          consumo: consumoProduccion,
          recuperosInternos: recuperosInternosVacios,
          recuperosExternos: recuperosExternosVacios,
          teorico: teoricoVacios,
        },
      };
    });
  }, [selectedDate, cierresPlanta, planillas, ventasVendedor, movimientosPlanta, productos, productionInput]);

  const handleSaveBalance = async () => {
    if (isSavingCierre) return;
    setIsSavingCierre(true);
    try {
      for (const d of balanceData) {
        if (d.llenos.produccionNueva > 0) {
          await addMovimientoPlanta({
            fecha: selectedDate,
            productoId: d.producto.id,
            cantidad: d.llenos.produccionNueva,
            tipo: 'entrada',
            concepto: 'Producción Diaria',
            esEnvase: false,
          });
          await addMovimientoPlanta({
            fecha: selectedDate,
            productoId: d.producto.id,
            cantidad: d.llenos.produccionNueva,
            tipo: 'salida',
            concepto: 'Consumo por Producción',
            esEnvase: true,
          });
        }
      }

      const saldos = balanceData.map(d => ({
        productoId: d.producto.id,
        cantidadFisica: physicalStock[d.producto.id] ?? d.llenos.teorico,
        cantidadTeorica: d.llenos.teorico,
        produccionDia: d.llenos.produccionHistorica + d.llenos.produccionNueva,
      }));

      await addCierrePlanta({
        fecha: selectedDate,
        saldos,
        cerradoPor: 'Admin',
      });

      setProductionInput({});
      showNotification('Balance diario guardado correctamente', 'success');
    } catch {
      showNotification('Error al guardar el balance', 'error');
    } finally {
      setIsSavingCierre(false);
    }
  };

  return (
    <div className={dv.container}>
      <div className={dv.headerRow}>
        <div>
          <h1 className={dv.title}>Control de planta</h1>
          <div className={styles.dateRow} style={{ marginTop: 8 }}>
            <Input type="date" value={selectedDate} onChange={e => setSelectedDate(e.target.value)} />
            <div>
              <div className={dv.primaryCell}>{formatDate(selectedDate)}</div>
              <div className={dv.mutedCell}>Sesión diaria</div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
          <Button onClick={() => setIsNewPlanillaOpen(true)}>
            <Plus size={16} /> Abrir nuevo reparto
          </Button>
          <span className={styles.workflowHint}>
            1. Apertura → 2. Recargas → 3. Cierre → 4. Auditoría
          </span>
        </div>
      </div>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>
          <span className={styles.dot} /> Repartos en curso ({repartosActivos.length})
        </h2>

        {repartosActivos.length > 0 ? (
          <div className={dv.grid3}>
            {repartosActivos.map(p => {
              const totalUnidades = (p.cargaInicial || []).reduce((s, i) => s + (i.cantidad || 0), 0);
              return (
                <Card key={p.id} className={styles.routeCard}>
                  <div className={styles.routeTop}>
                    <div>
                      <h3 className={styles.routeName}>{usuariosMap.get(p.repartidorId)?.nombre || 'S/N'}</h3>
                      <p className={dv.mutedCell} style={{ margin: '4px 0 0' }}>
                        Carga: <strong>{totalUnidades}</strong> unidades
                      </p>
                    </div>
                    <div className={dv.right}>
                      <span className={`${dv.badge} ${dv.badgeInfo}`}>En viaje</span>
                      <div className={dv.mutedCell} style={{ marginTop: 4 }}>{p.recargas?.length || 0} recarga(s)</div>
                    </div>
                  </div>
                  <div className={styles.routeActions}>
                    <Button size="sm" variant="secondary" onClick={() => setSelectedPlanilla(p)}>Gestionar</Button>
                    <Button size="sm" variant="primary" onClick={() => setIsClosingPlanilla(p)}>Cerrar</Button>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <div className={styles.emptyDashed}>
            <ClipboardCheck size={28} style={{ opacity: 0.4 }} />
            <span>No hay repartos activos para esta fecha.</span>
          </div>
        )}
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>
            <BarChart3 size={15} /> Balance de planta / auditoría
          </h2>
          <Button size="sm" onClick={handleSaveBalance} disabled={isSavingCierre}>
            {isSavingCierre ? 'Guardando...' : 'Guardar cierre de planta'}
          </Button>
        </div>

        <Card>
          <div className={dv.tableWrap}>
            <table className={dv.table}>
              <thead>
                <tr>
                  <th>Producto / Envase</th>
                  <th className={dv.right}>Inicial</th>
                  <th className={dv.center}>Producción</th>
                  <th className={dv.right}>Salidas</th>
                  <th className={dv.right}>Recuperos</th>
                  <th className={dv.right}>Teórico</th>
                  <th className={dv.center}>Físico</th>
                  <th className={dv.right}>Dif.</th>
                </tr>
              </thead>
              <tbody>
                {balanceData.map(d => {
                  const fisico = physicalStock[d.producto.id] ?? d.llenos.teorico;
                  const diferencia = fisico - d.llenos.teorico;
                  const entregados = d.llenos.salidasInternas + d.llenos.salidasExternas;
                  const recuperados = d.vacios.recuperosInternos + d.vacios.recuperosExternos;

                  if (
                    d.llenos.inicial === 0 &&
                    d.llenos.produccionHistorica === 0 &&
                    d.llenos.produccionNueva === 0 &&
                    entregados === 0 &&
                    fisico === 0 &&
                    recuperados === 0
                  ) {
                    return null;
                  }

                  return (
                    <tr key={d.producto.id}>
                      <td>
                        <div className={dv.primaryCell}>{d.producto.nombre}</div>
                        <div className={dv.mutedCell}>
                          {d.producto.tipo}
                          {d.producto.tipo === TipoProducto.RETORNABLE && (
                            <span className={`${dv.badge} ${dv.badgeInfo}`} style={{ marginLeft: 6 }}>
                              Vacíos: {d.vacios.teorico}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className={`${dv.num} ${dv.mono}`}>{d.llenos.inicial}</td>
                      <td className={dv.center}>
                        <div className={styles.numInput}>
                          <Input
                            type="number"
                            placeholder="0"
                            value={productionInput[d.producto.id] || ''}
                            onChange={e => setProductionInput(prev => ({ ...prev, [d.producto.id]: parseInt(e.target.value) || 0 }))}
                          />
                        </div>
                        {d.llenos.produccionHistorica > 0 && (
                          <div className={dv.mutedCell}>Cargado: {d.llenos.produccionHistorica}</div>
                        )}
                      </td>
                      <td className={`${dv.num} ${dv.numDanger}`}>-{entregados}</td>
                      <td className={`${dv.num} ${dv.numSuccess}`}>+{recuperados}</td>
                      <td className={dv.num}>{d.llenos.teorico}</td>
                      <td className={dv.center}>
                        <div className={styles.numInput}>
                          <Input
                            type="number"
                            value={fisico}
                            onChange={e => setPhysicalStock(prev => ({ ...prev, [d.producto.id]: parseInt(e.target.value) || 0 }))}
                            placeholder={d.llenos.teorico.toString()}
                          />
                        </div>
                      </td>
                      <td className={`${dv.num} ${diferencia === 0 ? dv.numSuccess : dv.numDanger}`}>
                        {diferencia > 0 ? `+${diferencia}` : diferencia}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </section>

      {repartosCerrados.length > 0 && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>
            <span className={`${styles.dot} ${styles.dotSuccess}`} /> Repartos finalizados ({repartosCerrados.length})
          </h2>
          <div className={dv.grid4}>
            {repartosCerrados.map(p => (
              <Card key={p.id} className={styles.routeCardClosed}>
                <div className={styles.routeTop}>
                  <h3 className={styles.routeName}>{usuariosMap.get(p.repartidorId)?.nombre || 'S/N'}</h3>
                  <span className={`${dv.badge} ${dv.badgeSuccess}`}>OK</span>
                </div>
                <div className={styles.routeActions}>
                  <Button size="sm" variant="secondary" onClick={() => setSelectedPlanilla(p)}>Ver</Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setConfirmAction({
                      title: '¿Reabrir reparto?',
                      message: 'Se revertirá el estado a Abierta.',
                      onConfirm: () => {
                        updatePlanilla({ ...p, estado: EstadoPlanilla.ABIERTA, devolucion: [] });
                        showNotification('Reparto reabierto', 'success');
                      },
                    })}
                  >
                    Reabrir
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      <Modal isOpen={isNewPlanillaOpen} onClose={() => setIsNewPlanillaOpen(false)}>
        <PlanillaForm
          usuarios={usuarios}
          productos={productos}
          planillas={planillas}
          onSave={(data) => {
            addPlanilla(data);
            setIsNewPlanillaOpen(false);
            showNotification('Reparto abierto', 'success');
          }}
          onClose={() => setIsNewPlanillaOpen(false)}
        />
      </Modal>

      <Modal isOpen={!!selectedPlanilla} onClose={() => setSelectedPlanilla(null)}>
        {selectedPlanilla && (
          <div className={dv.container}>
            <div className={styles.modalHeader}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <span className={`${dv.badge} ${selectedPlanilla.estado === EstadoPlanilla.ABIERTA ? dv.badgeInfo : dv.badgeSuccess}`}>
                    {selectedPlanilla.estado}
                  </span>
                  <span className={dv.mutedCell}>{formatDate(selectedPlanilla.fecha)}</span>
                </div>
                <h2 className={dv.title}>Reparto: {usuariosMap.get(selectedPlanilla.repartidorId)?.nombre}</h2>
              </div>
              <div className={dv.actionGroup}>
                {selectedPlanilla.estado === EstadoPlanilla.ABIERTA && (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => setIsRecargaOpen(true)}>+ Recarga</Button>
                    <Button size="sm" onClick={() => setIsClosingPlanilla(selectedPlanilla)}>Cerrar reparto</Button>
                  </>
                )}
                {selectedPlanilla.estado === EstadoPlanilla.CERRADA && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setConfirmAction({
                      title: '¿Reabrir reparto?',
                      message: 'Se revertirá el ingreso de stock a planta.',
                      onConfirm: () => {
                        updatePlanilla({ ...selectedPlanilla, estado: EstadoPlanilla.ABIERTA, devolucion: [] });
                        setSelectedPlanilla(null);
                        showNotification('Reparto reabierto', 'success');
                      },
                    })}
                  >
                    Reabrir
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => setConfirmAction({
                    title: '¿Eliminar reparto?',
                    message: 'Esta acción eliminará la planilla seleccionada.',
                    onConfirm: () => {
                      deletePlanilla(selectedPlanilla.id);
                      setSelectedPlanilla(null);
                    },
                  })}
                >
                  Eliminar
                </Button>
              </div>
            </div>

            <div className={dv.grid2}>
              <Card title="Auditoría de ventas (remitos)">
                <div className={dv.tableWrap}>
                  <table className={dv.table}>
                    <thead>
                      <tr>
                        <th>Producto</th>
                        <th className={dv.right}>Entreg.</th>
                        <th className={dv.right}>Remitos</th>
                        <th className={dv.right}>Dif.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {productos.filter(p => p.tipo !== TipoProducto.EQUIPO).map(p => {
                        let entregadoReparto = selectedPlanilla.cargaInicial.find(i => i.productoId === p.id)?.cantidad || 0;
                        selectedPlanilla.recargas?.forEach(r => {
                          entregadoReparto += r.items.find(i => i.productoId === p.id)?.cantidad || 0;
                        });
                        if (selectedPlanilla.estado === EstadoPlanilla.CERRADA) {
                          entregadoReparto -= selectedPlanilla.devolucion?.find(d => d.productoId === p.id)?.cantidadLlenos || 0;
                        }

                        const remitosDelDia = remitos.filter(r => r.fecha === selectedPlanilla.fecha && r.vendedorId === selectedPlanilla.repartidorId);
                        const entregadoRemitos = remitosDelDia.reduce((sum, r) => sum + (r.movimientos.find(m => m.productoId === p.id)?.entregados || 0), 0);

                        if (entregadoReparto === 0 && entregadoRemitos === 0) return null;
                        const diff = entregadoRemitos - entregadoReparto;

                        return (
                          <tr key={p.id}>
                            <td className={dv.primaryCell}>{p.nombre}</td>
                            <td className={dv.num}>{selectedPlanilla.estado === EstadoPlanilla.ABIERTA ? '...' : entregadoReparto}</td>
                            <td className={dv.num}>{entregadoRemitos}</td>
                            <td className={`${dv.num} ${diff === 0 ? dv.numSuccess : dv.numDanger}`}>
                              {selectedPlanilla.estado === EstadoPlanilla.ABIERTA ? '-' : (diff > 0 ? `+${diff}` : diff)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>

              <div className={dv.container}>
                <div className={styles.detailBox}>
                  <p className={dv.kpiLabel} style={{ margin: 0 }}>Carga inicial</p>
                  {selectedPlanilla.cargaInicial.map(item => (
                    <div key={item.productoId} className={styles.detailRow}>
                      <span>{productosMap.get(item.productoId)?.nombre}</span>
                      <strong>{item.cantidad}</strong>
                    </div>
                  ))}
                </div>

                {selectedPlanilla.recargas && selectedPlanilla.recargas.length > 0 && (
                  <div className={styles.detailBox}>
                    <p className={dv.kpiLabel} style={{ margin: 0 }}>Recargas ({selectedPlanilla.recargas.length})</p>
                    {selectedPlanilla.recargas.map((rec, idx) => (
                      <div key={idx}>
                        {rec.items.map(item => (
                          <div key={item.productoId} className={styles.detailRow}>
                            <span>{productosMap.get(item.productoId)?.nombre}</span>
                            <strong>+{item.cantidad}</strong>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}

                {selectedPlanilla.estado === EstadoPlanilla.CERRADA && selectedPlanilla.devolucion && (
                  <div className={styles.detailBox}>
                    <p className={dv.kpiLabel} style={{ margin: 0 }}>Devolución (retorno)</p>
                    {selectedPlanilla.devolucion.map(item => (
                      <div key={item.productoId} className={styles.detailRow}>
                        <span>{productosMap.get(item.productoId)?.nombre}</span>
                        <span>L: <strong>{item.cantidadLlenos}</strong> · V: <strong>{item.cantidadVacios}</strong></span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={isRecargaOpen} onClose={() => setIsRecargaOpen(false)}>
        <RecargaModal
          productos={productos}
          onSave={(carga, descarga) => {
            if (selectedPlanilla) {
              const updatedPlanilla = { ...selectedPlanilla };
              if (!updatedPlanilla.recargas) updatedPlanilla.recargas = [];
              updatedPlanilla.recargas.push({
                hora: new Date().toLocaleTimeString(),
                items: carga,
                vaciosDescargados: descarga,
              });
              updatePlanilla(updatedPlanilla);
              setIsRecargaOpen(false);
              showNotification('Recarga registrada', 'success');
            }
          }}
          onClose={() => setIsRecargaOpen(false)}
        />
      </Modal>

      <Modal isOpen={!!isClosingPlanilla} onClose={() => setIsClosingPlanilla(null)}>
        {isClosingPlanilla && (
          <CierrePlanillaModal
            planilla={isClosingPlanilla}
            productos={productos}
            onConfirm={confirmClosePlanilla}
            onClose={() => setIsClosingPlanilla(null)}
          />
        )}
      </Modal>

      <Modal isOpen={!!confirmAction} onClose={() => setConfirmAction(null)}>
        {confirmAction && (
          <div className={dv.form}>
            <h2 className={dv.title}>{confirmAction.title}</h2>
            <p className={dv.subtitle}>{confirmAction.message}</p>
            <div className={dv.formFooter}>
              <Button variant="secondary" onClick={() => setConfirmAction(null)}>Cancelar</Button>
              <Button
                variant="danger"
                onClick={() => {
                  confirmAction.onConfirm();
                  setConfirmAction(null);
                }}
              >
                Confirmar
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default GestionStockView;
