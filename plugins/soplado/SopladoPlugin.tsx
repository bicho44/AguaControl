import React, { useState } from 'react';
import { Beaker, Pencil, Plus, Trash2 } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend } from 'recharts';
import { useDataStore } from '../../hooks/useDataStore';
import { useAuth } from '../../context/AuthContext';
import { Button, Card, Input } from '../../src/shared/ui';
import dv from '../../src/shared/ui/DataView.module.css';
import styles from './SopladoPlugin.module.css';
import SearchableSelect from '../../components/SearchableSelect';
import Modal from '../../components/Modal';
import { Preforma, Molde, ProduccionSoplado, EntregaSoplado, InsumoSoplado } from './types';
import { Rol } from '../../types';

const SopladoPlugin: React.FC = () => {
  const {
    preformas,
    moldes,
    produccionSoplado,
    entregasSoplado,
    productos,
    clientes,
    insumosSoplado,
    addPreforma,
    updatePreforma,
    deletePreforma,
    addMolde,
    updateMolde,
    deleteMolde,
    addInsumoSoplado,
    updateInsumoSoplado,
    deleteInsumoSoplado,
    addProduccionSoplado,
    updateProduccionSoplado,
    deleteProduccionSoplado,
    addEntregaSoplado,
    updateEntregaSoplado,
    deleteEntregaSoplado,
  } = useDataStore();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'dashboard' | 'inventario' | 'produccion' | 'logistica'>('dashboard');
  const [activeBar, setActiveBar] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalType, setModalType] = useState<'preforma' | 'molde' | 'produccion' | 'entrega' | 'insumo' | null>(null);
  const [editingItem, setEditingItem] = useState<any>(null);

  const isAdmin = user?.rol === Rol.ADMINISTRADOR || user?.rol === Rol.SOPLADOR;

  const [preformaForm, setPreformaForm] = useState<Partial<Preforma>>({ color: '', peso: 0, material: 'PET', stockActual: 0, puntoReposicion: 0 });
  const [moldeForm, setMoldeForm] = useState<Partial<Molde>>({ nombre: '', litros: 0, preformaId: '' });
  const [insumoForm, setInsumoForm] = useState<Partial<InsumoSoplado>>({ nombre: '', stockActual: 0, puntoReposicion: 0 });
  const [produccionForm, setProduccionForm] = useState<Partial<ProduccionSoplado>>({ fecha: new Date().toISOString().split('T')[0], moldeId: '', cantidadProducida: 0, merma: 0 });
  const [entregaForm, setEntregaForm] = useState<Partial<EntregaSoplado>>({ fecha: new Date().toISOString().split('T')[0], moldeId: '', destino: 'PLANTA', cantidad: 0, insumos: [] });

  const openModal = (type: 'preforma' | 'molde' | 'produccion' | 'entrega' | 'insumo', item?: any) => {
    setModalType(type);
    setEditingItem(item || null);
    if (item) {
      if (type === 'preforma') setPreformaForm(item);
      if (type === 'molde') setMoldeForm(item);
      if (type === 'insumo') setInsumoForm(item);
      if (type === 'produccion') setProduccionForm(item);
      if (type === 'entrega') setEntregaForm(item);
    } else {
      if (type === 'preforma') setPreformaForm({ color: '', peso: 0, material: 'PET', stockActual: 0, puntoReposicion: 0 });
      if (type === 'molde') setMoldeForm({ nombre: '', litros: 0, preformaId: '' });
      if (type === 'insumo') setInsumoForm({ nombre: '', stockActual: 0, puntoReposicion: 0 });
      if (type === 'produccion') setProduccionForm({ fecha: new Date().toISOString().split('T')[0], moldeId: '', cantidadProducida: 0, merma: 0 });
      if (type === 'entrega') setEntregaForm({ fecha: new Date().toISOString().split('T')[0], moldeId: '', destino: 'PLANTA', cantidad: 0, insumos: [] });
    }
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (modalType === 'preforma') {
      if (editingItem) await updatePreforma({ ...editingItem, ...preformaForm } as Preforma);
      else await addPreforma(preformaForm as Preforma);
    } else if (modalType === 'molde') {
      if (editingItem) await updateMolde({ ...editingItem, ...moldeForm } as Molde);
      else await addMolde(moldeForm as Molde);
    } else if (modalType === 'insumo') {
      if (editingItem) await updateInsumoSoplado({ ...editingItem, ...insumoForm } as InsumoSoplado);
      else await addInsumoSoplado(insumoForm as InsumoSoplado);
    } else if (modalType === 'produccion') {
      if (editingItem) await updateProduccionSoplado({ ...editingItem, ...produccionForm, operadorId: user?.id || '' } as ProduccionSoplado);
      else await addProduccionSoplado({ ...produccionForm, operadorId: user?.id || '' } as ProduccionSoplado);
    } else if (modalType === 'entrega') {
      if (editingItem) await updateEntregaSoplado({ ...editingItem, ...entregaForm } as EntregaSoplado);
      else await addEntregaSoplado(entregaForm as EntregaSoplado);
    }
    setIsModalOpen(false);
  };

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload || !payload.length) return null;
    const items = activeBar ? payload.filter((p: any) => p.dataKey === activeBar) : payload;
    if (items.length === 0) return null;
    return (
      <div className={styles.tooltip}>
        <div className={dv.kpiLabel}>{label}</div>
        {items.map((entry: any, idx: number) => (
          <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: entry.color }} />
            <span>{entry.name}:</span>
            <strong>{entry.value}</strong>
          </div>
        ))}
      </div>
    );
  };

  const renderDashboard = () => {
    const totalProducido = produccionSoplado.reduce((sum, p) => sum + (p.cantidadProducida || 0), 0);
    const totalEntregado = entregasSoplado.reduce((sum, e) => sum + (e.cantidad || 0), 0);
    const chartDataMap: Record<string, any> = {};
    entregasSoplado.forEach(e => {
      const dateDay = e.fecha.substring(0, 10);
      if (!chartDataMap[dateDay]) chartDataMap[dateDay] = { name: dateDay };
      const moldeName = moldes.find(m => m.id === e.moldeId)?.nombre || 'Desconocido';
      chartDataMap[dateDay][moldeName] = (chartDataMap[dateDay][moldeName] || 0) + (e.cantidad || 0);
    });
    const chartData = Object.values(chartDataMap).sort((a, b) => a.name.localeCompare(b.name));

    return (
      <div className={dv.container}>
        <div className={dv.grid4}>
          <div className={dv.kpiCard}>
            <p className={dv.kpiLabel}>Total producido (histórico)</p>
            <p className={dv.kpiValue}>{totalProducido}</p>
          </div>
          <div className={dv.kpiCard}>
            <p className={dv.kpiLabel}>Total entregado</p>
            <p className={dv.kpiValue}>{totalEntregado}</p>
          </div>
        </div>

        <div className={dv.grid2}>
          <Card title="Evolución de salidas (diario)">
            {chartData.length > 0 ? (
              <div className={styles.chartBox}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <XAxis dataKey="name" fontSize={11} stroke="#7da5b8" tickFormatter={(val) => val.substring(5).replace('-', '/')} />
                    <YAxis fontSize={11} stroke="#7da5b8" />
                    <Tooltip content={<CustomTooltip />} cursor={{ fill: 'transparent' }} />
                    <Legend />
                    {moldes.map((m, idx) => (
                      <Bar
                        key={m.id}
                        dataKey={m.nombre}
                        stackId="a"
                        fill={`hsl(${(idx * 45 + 200) % 360}, 65%, 48%)`}
                        radius={[4, 4, 0, 0]}
                        onMouseEnter={() => setActiveBar(m.nombre)}
                        onMouseLeave={() => setActiveBar(null)}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className={dv.empty}>No hay datos de salidas registrados aún.</div>
            )}
          </Card>

          <div className={dv.container}>
            <Card title="Stock soplado actual (terminados)">
              <div className={dv.form} style={{ gap: 8 }}>
                {moldes.map(m => {
                  const prodHist = produccionSoplado.filter(p => p.moldeId === m.id).reduce((sum, p) => sum + (p.cantidadProducida || 0), 0);
                  const entHist = entregasSoplado.filter(e => e.moldeId === m.id).reduce((sum, e) => sum + (e.cantidad || 0), 0);
                  const stockDin = prodHist - entHist;
                  return (
                    <div key={m.id} className={styles.itemRow}>
                      <div>
                        <div className={dv.primaryCell}>{m.nombre}</div>
                        <div className={dv.mutedCell}>{m.litros}L</div>
                      </div>
                      <span className={`${dv.num} ${stockDin < 0 ? dv.numDanger : ''}`}>{stockDin}</span>
                    </div>
                  );
                })}
                {moldes.length === 0 && <div className={dv.mutedCell}>Sin moldes registrados.</div>}
              </div>
            </Card>

            <Card title="Stock insumos asociados">
              <div className={dv.form} style={{ gap: 8 }}>
                {insumosSoplado.map(i => (
                  <div key={i.id} className={styles.itemRow}>
                    <div className={dv.primaryCell}>{i.nombre}</div>
                    <span className={`${dv.num} ${i.stockActual <= i.puntoReposicion ? dv.numDanger : dv.numSuccess}`}>
                      {i.stockActual || 0}
                    </span>
                  </div>
                ))}
                {insumosSoplado.length === 0 && <div className={dv.mutedCell}>No hay insumos registrados.</div>}
              </div>
            </Card>
          </div>
        </div>
      </div>
    );
  };

  const renderInventario = () => (
    <div className={dv.container}>
      <div className={dv.headerRow}>
        <h3 className={dv.title}>Preformas</h3>
        <Button size="sm" onClick={() => openModal('preforma')}><Plus size={14} /> Nueva</Button>
      </div>
      <div className={dv.grid3}>
        {preformas.map(p => (
          <Card key={p.id}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <div>
                <div className={dv.primaryCell}>{p.color} — {p.peso}g</div>
                <div className={dv.mutedCell}>{p.material}</div>
              </div>
              <div className={dv.right}>
                <div className={`${dv.kpiValue} ${p.stockActual <= p.puntoReposicion ? dv.numDanger : ''}`}>{p.stockActual}</div>
                <div className={dv.mutedCell}>Stock actual</div>
              </div>
            </div>
            <div className={dv.actionGroup} style={{ width: '100%' }}>
              <Button variant="secondary" size="sm" onClick={() => openModal('preforma', p)}>Editar</Button>
              {isAdmin && <Button variant="danger" size="sm" onClick={() => deletePreforma(p.id)}>Eliminar</Button>}
            </div>
          </Card>
        ))}
      </div>

      <div className={dv.headerRow}>
        <h3 className={dv.title}>Moldes</h3>
        <Button size="sm" onClick={() => openModal('molde')}><Plus size={14} /> Nuevo</Button>
      </div>
      <div className={dv.grid3}>
        {moldes.map(m => (
          <Card key={m.id}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <div>
                <div className={dv.primaryCell}>{m.nombre}</div>
                <div className={dv.mutedCell}>{m.litros}L · {preformas.find(p => p.id === m.preformaId)?.color || 'N/A'}</div>
              </div>
              <div className={dv.right}>
                <div className={dv.kpiValue}>{m.stockActual || 0}</div>
                <div className={dv.mutedCell}>Bidones</div>
              </div>
            </div>
            <div className={dv.actionGroup}>
              <Button variant="secondary" size="sm" onClick={() => openModal('molde', m)}>Editar</Button>
              {isAdmin && <Button variant="danger" size="sm" onClick={() => deleteMolde(m.id)}>Eliminar</Button>}
            </div>
          </Card>
        ))}
      </div>

      <div className={dv.headerRow}>
        <h3 className={dv.title}>Insumos asociados (tapas, manijas)</h3>
        <Button size="sm" onClick={() => openModal('insumo')}><Plus size={14} /> Nuevo</Button>
      </div>
      <div className={dv.grid3}>
        {insumosSoplado.map(i => (
          <Card key={i.id}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <div className={dv.primaryCell}>{i.nombre}</div>
              <div className={dv.right}>
                <div className={`${dv.kpiValue} ${i.stockActual <= i.puntoReposicion ? dv.numDanger : ''}`}>{i.stockActual}</div>
                <div className={dv.mutedCell}>Stock actual</div>
              </div>
            </div>
            <div className={dv.actionGroup}>
              <Button variant="secondary" size="sm" onClick={() => openModal('insumo', i)}>Editar</Button>
              {isAdmin && <Button variant="danger" size="sm" onClick={() => deleteInsumoSoplado(i.id)}>Eliminar</Button>}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );

  const renderProduccion = () => (
    <div className={dv.container}>
      <div className={dv.headerRow}>
        <h3 className={dv.title}>Producción diaria</h3>
        <Button onClick={() => openModal('produccion')}><Plus size={15} /> Cargar soplado</Button>
      </div>
      <div className={dv.form} style={{ gap: 8 }}>
        {[...produccionSoplado].sort((a, b) => b.fecha.localeCompare(a.fecha)).map(p => (
          <div key={p.id} className={styles.itemRow}>
            <div>
              <div className={dv.primaryCell}>{moldes.find(m => m.id === p.moldeId)?.nombre || 'Molde desconocido'}</div>
              <div className={dv.mutedCell}>{p.fecha}</div>
            </div>
            <div className={dv.actionGroup}>
              <div className={dv.right}>
                <div className={`${dv.num} ${dv.numSuccess}`}>+{p.cantidadProducida}</div>
                {p.merma > 0 && <div className={dv.mutedCell}>Merma: {p.merma}</div>}
              </div>
              {isAdmin && (
                <>
                  <Button variant="ghost" size="sm" onClick={() => openModal('produccion', p)} aria-label="Editar"><Pencil size={15} /></Button>
                  <Button variant="ghost" size="sm" onClick={() => deleteProduccionSoplado(p.id)} aria-label="Eliminar"><Trash2 size={15} style={{ color: 'var(--color-danger)' }} /></Button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const renderLogistica = () => (
    <div className={dv.container}>
      <div className={dv.headerRow}>
        <h3 className={dv.title}>Entregas y salidas</h3>
        <Button onClick={() => openModal('entrega')}><Plus size={15} /> Registrar entrega</Button>
      </div>
      <div className={dv.form} style={{ gap: 8 }}>
        {[...entregasSoplado].sort((a, b) => b.fecha.localeCompare(a.fecha)).map(e => (
          <div key={e.id} className={styles.itemRow}>
            <div>
              <div className={dv.primaryCell}>{moldes.find(m => m.id === e.moldeId)?.nombre || 'Molde desconocido'}</div>
              <div className={dv.mutedCell}>
                Destino: <strong>{e.destino === 'PLANTA' ? 'PLANTA INTERNA' : (clientes.find(c => c.id === e.destino)?.nombre || e.destino)}</strong> · {e.fecha}
              </div>
              {e.insumos && e.insumos.length > 0 && (
                <div className={dv.mutedCell}>
                  {e.insumos.map((ins, idx) => (
                    <span key={idx} style={{ marginRight: 8 }}>
                      {insumosSoplado.find(i => i.id === ins.insumoId)?.nombre || 'Insumo'} × {ins.cantidad}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className={dv.actionGroup}>
              <span className={dv.num}>-{e.cantidad}</span>
              {isAdmin && (
                <>
                  <Button variant="ghost" size="sm" onClick={() => openModal('entrega', e)} aria-label="Editar"><Pencil size={15} /></Button>
                  <Button variant="ghost" size="sm" onClick={() => deleteEntregaSoplado(e.id)} aria-label="Eliminar"><Trash2 size={15} style={{ color: 'var(--color-danger)' }} /></Button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className={dv.container}>
      <div className={styles.pluginHeader}>
        <div className={styles.brandRow}>
          <div className={styles.brandIcon}><Beaker size={22} /></div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h1 className={dv.title}>Soplado de Bidones</h1>
              <span className={`${dv.badge} ${dv.badgeInfo}`}>v2.0.0</span>
            </div>
            <p className={dv.subtitle}>Gestión de producción y stock de descartables</p>
          </div>
        </div>

        <div className={dv.segmented} role="tablist">
          {([
            ['dashboard', 'Dashboard'],
            ['produccion', 'Producción'],
            ['logistica', 'Logística'],
            ['inventario', 'Inventario base'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeTab === key}
              onClick={() => setActiveTab(key)}
              className={`${dv.segButton} ${activeTab === key ? dv.segButtonActive : ''}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'dashboard' && renderDashboard()}
      {activeTab === 'inventario' && renderInventario()}
      {activeTab === 'produccion' && renderProduccion()}
      {activeTab === 'logistica' && renderLogistica()}

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingItem ? 'Editar registro' : `Nuevo registro de ${modalType}`}
      >
        <div className={dv.form}>
          {modalType === 'preforma' && (
            <>
              <Input label="Color" value={preformaForm.color} onChange={e => setPreformaForm({ ...preformaForm, color: e.target.value })} placeholder="Ej: Azul, Cristal" />
              <div className={dv.grid2}>
                <Input label="Peso (gr)" type="number" value={preformaForm.peso} onChange={e => setPreformaForm({ ...preformaForm, peso: Number(e.target.value) })} />
                <Input label="Material" value={preformaForm.material} onChange={e => setPreformaForm({ ...preformaForm, material: e.target.value })} />
                <Input label="Stock inicial" type="number" value={preformaForm.stockActual} onChange={e => setPreformaForm({ ...preformaForm, stockActual: Number(e.target.value) })} />
                <Input label="Punto reposición" type="number" value={preformaForm.puntoReposicion} onChange={e => setPreformaForm({ ...preformaForm, puntoReposicion: Number(e.target.value) })} />
              </div>
            </>
          )}

          {modalType === 'molde' && (
            <>
              <Input label="Nombre del molde" value={moldeForm.nombre} onChange={e => setMoldeForm({ ...moldeForm, nombre: e.target.value })} placeholder="Ej: Bidón 5L Reforzado" />
              <Input label="Capacidad (litros)" type="number" value={moldeForm.litros} onChange={e => setMoldeForm({ ...moldeForm, litros: Number(e.target.value) })} />
              <SearchableSelect
                label="Preforma que utiliza"
                value={moldeForm.preformaId || ''}
                onChange={v => setMoldeForm({ ...moldeForm, preformaId: v })}
                options={[
                  { value: '', label: 'Seleccionar preforma' },
                  ...preformas.map(p => ({ value: p.id, label: `${p.color} - ${p.peso}g`, searchTerms: `${p.color} ${p.peso}g` })),
                ]}
              />
            </>
          )}

          {modalType === 'insumo' && (
            <>
              <Input label="Nombre del insumo" value={insumoForm.nombre} onChange={e => setInsumoForm({ ...insumoForm, nombre: e.target.value })} placeholder="Ej: Tapas, Manijas" />
              <div className={dv.grid2}>
                <Input label="Stock inicial" type="number" value={insumoForm.stockActual} onChange={e => setInsumoForm({ ...insumoForm, stockActual: Number(e.target.value) })} />
                <Input label="Punto reposición" type="number" value={insumoForm.puntoReposicion} onChange={e => setInsumoForm({ ...insumoForm, puntoReposicion: Number(e.target.value) })} />
              </div>
            </>
          )}

          {modalType === 'produccion' && (
            <>
              <Input label="Fecha" type="date" value={produccionForm.fecha} onChange={e => setProduccionForm({ ...produccionForm, fecha: e.target.value })} />
              <SearchableSelect
                label="Molde / Producto"
                value={produccionForm.moldeId || ''}
                onChange={v => setProduccionForm({ ...produccionForm, moldeId: v })}
                options={[{ value: '', label: 'Seleccionar molde' }, ...moldes.map(m => ({ value: m.id, label: m.nombre }))]}
              />
              <div className={dv.grid2}>
                <div>
                  <span className={dv.kpiLabel} style={{ display: 'block', marginBottom: 4 }}>Cantidad producida</span>
                  <div className={styles.stepper}>
                    <button type="button" className={styles.stepBtn} onClick={() => setProduccionForm(f => ({ ...f, cantidadProducida: Math.max(0, (f.cantidadProducida || 0) - 10) }))}>-10</button>
                    <input type="number" className={styles.stepInput} value={produccionForm.cantidadProducida} onChange={e => setProduccionForm({ ...produccionForm, cantidadProducida: Number(e.target.value) })} />
                    <button type="button" className={styles.stepBtn} onClick={() => setProduccionForm(f => ({ ...f, cantidadProducida: (f.cantidadProducida || 0) + 10 }))}>+10</button>
                  </div>
                </div>
                <Input label="Merma (descarte)" type="number" value={produccionForm.merma} onChange={e => setProduccionForm({ ...produccionForm, merma: Number(e.target.value) })} />
              </div>
            </>
          )}

          {modalType === 'entrega' && (
            <>
              <Input label="Fecha" type="date" value={entregaForm.fecha} onChange={e => setEntregaForm({ ...entregaForm, fecha: e.target.value })} />
              <SearchableSelect
                label="Producto a entregar"
                value={entregaForm.moldeId || ''}
                onChange={v => setEntregaForm({ ...entregaForm, moldeId: v })}
                options={[{ value: '', label: 'Seleccionar producto' }, ...moldes.map(m => ({ value: m.id, label: m.nombre }))]}
              />
              <SearchableSelect
                label="Destino"
                value={entregaForm.destino || ''}
                onChange={v => setEntregaForm({ ...entregaForm, destino: v })}
                options={[
                  { value: 'PLANTA', label: 'PLANTA INTERNA (Llenado)', searchTerms: 'planta interna llenado' },
                  ...clientes.map(c => ({ value: c.id, label: c.nombre })),
                ]}
              />
              {entregaForm.destino === 'PLANTA' && (
                <SearchableSelect
                  label="Asociar a producto (stock envases planta)"
                  value={entregaForm.productoDestinoId || ''}
                  onChange={v => setEntregaForm({ ...entregaForm, productoDestinoId: v })}
                  options={[
                    { value: '', label: 'Seleccione producto a impactar...' },
                    ...productos.filter(p => p.tipo === 'Descartable').map(p => ({ value: p.id, label: `${p.nombre} (${p.litros}L)` })),
                  ]}
                />
              )}
              <div>
                <span className={dv.kpiLabel} style={{ display: 'block', marginBottom: 4 }}>Cantidad</span>
                <div className={styles.stepper}>
                  <button type="button" className={styles.stepBtn} onClick={() => setEntregaForm(f => ({ ...f, cantidad: Math.max(0, (f.cantidad || 0) - 50) }))}>-50</button>
                  <input type="number" className={styles.stepInput} value={entregaForm.cantidad} onChange={e => setEntregaForm({ ...entregaForm, cantidad: Number(e.target.value) })} />
                  <button type="button" className={styles.stepBtn} onClick={() => setEntregaForm(f => ({ ...f, cantidad: (f.cantidad || 0) + 50 }))}>+50</button>
                </div>
              </div>

              <div className={dv.form} style={{ gap: 8, paddingTop: 'var(--space-3)', borderTop: '1px solid var(--color-border)' }}>
                <span className={dv.kpiLabel} style={{ margin: 0 }}>Insumos asociados (opcional)</span>
                {entregaForm.insumos?.map((ins, idx) => (
                  <div key={idx} className={styles.insumoRow}>
                    <SearchableSelect
                      value={ins.insumoId}
                      onChange={v => {
                        const next = [...(entregaForm.insumos || [])];
                        next[idx].insumoId = v;
                        setEntregaForm({ ...entregaForm, insumos: next });
                      }}
                      options={[{ value: '', label: 'Seleccionar insumo' }, ...insumosSoplado.map(i => ({ value: i.id, label: i.nombre }))]}
                    />
                    <Input
                      type="number"
                      value={ins.cantidad}
                      onChange={e => {
                        const next = [...(entregaForm.insumos || [])];
                        next[idx].cantidad = Number(e.target.value);
                        setEntregaForm({ ...entregaForm, insumos: next });
                      }}
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        const next = [...(entregaForm.insumos || [])];
                        next.splice(idx, 1);
                        setEntregaForm({ ...entregaForm, insumos: next });
                      }}
                    >
                      <Trash2 size={15} style={{ color: 'var(--color-danger)' }} />
                    </Button>
                  </div>
                ))}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setEntregaForm({ ...entregaForm, insumos: [...(entregaForm.insumos || []), { insumoId: '', cantidad: 0 }] })}
                >
                  <Plus size={14} /> Agregar insumo
                </Button>
              </div>
            </>
          )}

          <div className={dv.formFooter}>
            <Button variant="secondary" onClick={() => setIsModalOpen(false)}>Cancelar</Button>
            <Button onClick={handleSave}>Guardar</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default SopladoPlugin;
