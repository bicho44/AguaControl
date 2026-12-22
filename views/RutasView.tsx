import React, { useState, useMemo, useEffect } from 'react';
import { MapPin } from 'lucide-react';
import { Cliente, Usuario, Rol, DiaSemana } from '../types';
import { Button, Card, Input } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';
import { useNotification } from '../context/NotificationContext';
import MapPickerModal from '../components/MapPickerModal';

interface RutasViewProps {
  clientes: Cliente[];
  usuarios: Usuario[];
  updateRutasMasivo: (
    updates: { clienteId: string; sucursalId: string; dia: DiaSemana; repartidorId: string | null }[]
  ) => Promise<void>;
  updateCliente: (cliente: Cliente) => void;
}

const getInitials = (name: string) =>
  name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

const diasOrdenados: DiaSemana[] = [
  DiaSemana.LUNES,
  DiaSemana.MARTES,
  DiaSemana.MIERCOLES,
  DiaSemana.JUEVES,
  DiaSemana.VIERNES,
  DiaSemana.SABADO,
];

const RutasView: React.FC<RutasViewProps> = ({
  clientes,
  usuarios,
  updateRutasMasivo,
  updateCliente,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [dayFilter, setDayFilter] = useState<DiaSemana | 'TODOS'>('TODOS');
  const [selectedRepartidorId, setSelectedRepartidorId] = useState<string>('');
  const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set());
  const [editingLocation, setEditingLocation] = useState<{
    clienteId: string;
    sucursalId: string;
    lat?: number;
    lng?: number;
    address: string;
  } | null>(null);

  const { showNotification } = useNotification();
  const repartidores = useMemo(() => usuarios.filter((u) => u.rol === Rol.REPARTIDOR), [usuarios]);

  useEffect(() => {
    if (!selectedRepartidorId && repartidores.length > 0) {
      setSelectedRepartidorId(repartidores[0].id);
    }
  }, [repartidores, selectedRepartidorId]);

  const flatRows = useMemo(() => {
    const term = searchTerm.toLowerCase();
    const rows: {
      id: string;
      clienteId: string;
      clienteNombre: string;
      sucursalId: string;
      sucursalNombre: string;
      direccion: string;
      lat?: number;
      lng?: number;
      dias: Record<string, string | null>;
    }[] = [];

    clientes.forEach((c) => {
      if (c.estado === 'Inactivo') return;
      c.sucursales.forEach((s) => {
        const diasMap: Record<string, string | null> = {};
        diasOrdenados.forEach((d) => {
          if (s.repartidoresPorDia && s.repartidoresPorDia[d]) {
            diasMap[d] = s.repartidoresPorDia[d];
          } else if (s.diasReparto?.includes(d)) {
            diasMap[d] = repartidores.length > 0 ? repartidores[0].id : 'unknown';
          } else {
            diasMap[d] = null;
          }
        });

        rows.push({
          id: `${c.id}_${s.id}`,
          clienteId: c.id,
          clienteNombre: c.nombre,
          sucursalId: s.id,
          sucursalNombre: s.nombre,
          direccion: s.direccion,
          lat: s.lat,
          lng: s.lng,
          dias: diasMap,
        });
      });
    });

    return rows
      .filter((r) => {
        const matchesSearch =
          (r.clienteNombre || '').toLowerCase().includes(term) ||
          (r.direccion || '').toLowerCase().includes(term);
        const matchesDay = dayFilter === 'TODOS' || r.dias[dayFilter] !== null;
        return matchesSearch && matchesDay;
      })
      .sort((a, b) => {
        const nameCompare = (a.clienteNombre || '').localeCompare(b.clienteNombre || '');
        return nameCompare !== 0 ? nameCompare : (a.sucursalNombre || '').localeCompare(b.sucursalNombre || '');
      });
  }, [clientes, repartidores, searchTerm, dayFilter]);

  const handleBulkUpdate = async (
    updates: { clienteId: string; sucursalId: string; dia: DiaSemana; repartidorId: string | null }[]
  ) => {
    try {
      await updateRutasMasivo(updates);
    } catch {
      showNotification('Error al actualizar rutas.', 'error');
    }
  };

  const handleCellClick = (rowId: string, dia: DiaSemana, currentDriverId: string | null) => {
    if (!selectedRepartidorId) {
      showNotification('Seleccioná un repartidor primero.', 'error');
      return;
    }
    const newDriverId = currentDriverId === selectedRepartidorId ? null : selectedRepartidorId;
    const [clienteId, sucursalId] = rowId.split('_');
    handleBulkUpdate([{ clienteId, sucursalId, dia, repartidorId: newDriverId }]);
  };

  const handleMassAssignDay = (dia: DiaSemana) => {
    if (selectedRows.size === 0) return;
    const updates = Array.from(selectedRows).map((rowId) => {
      const [clienteId, sucursalId] = rowId.split('_');
      return { clienteId, sucursalId, dia, repartidorId: selectedRepartidorId };
    });
    handleBulkUpdate(updates);
    showNotification(`Asignado ${dia} a ${selectedRows.size} sucursales.`, 'success');
    setSelectedRows(new Set());
  };

  const toggleRowSelection = (rowId: string) => {
    setSelectedRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  };

  const toggleAllRows = () => {
    if (selectedRows.size === flatRows.length) setSelectedRows(new Set());
    else setSelectedRows(new Set(flatRows.map((r) => r.id)));
  };

  const handleSaveLocation = async (lat: number, lng: number, address: string) => {
    if (!editingLocation) return;
    try {
      const cliente = clientes.find((c) => c.id === editingLocation.clienteId);
      if (cliente) {
        const updatedCliente: Cliente = {
          ...cliente,
          sucursales: cliente.sucursales.map((s) =>
            s.id === editingLocation.sucursalId ? { ...s, lat, lng, direccion: address } : s
          ),
        };
        await updateCliente(updatedCliente);
        showNotification('Ubicación actualizada.', 'success');
      }
    } catch {
      showNotification('Error al guardar ubicación.', 'error');
    } finally {
      setEditingLocation(null);
    }
  };

  const activeDriver = repartidores.find((r) => r.id === selectedRepartidorId);

  return (
    <section className={dv.container} aria-label="Matriz de rutas">
      <div className={dv.toolbar}>
        <div className={dv.toolbarGroup}>
          <span className={dv.mutedCell} style={{ fontWeight: 600 }}>
            Repartidor activo:
          </span>
          <div className={dv.segmented} role="tablist" aria-label="Repartidor activo">
            {repartidores.map((rep) => (
              <button
                key={rep.id}
                type="button"
                role="tab"
                aria-selected={selectedRepartidorId === rep.id}
                onClick={() => setSelectedRepartidorId(rep.id)}
                className={`${dv.segButton} ${selectedRepartidorId === rep.id ? dv.segButtonActive : ''}`.trim()}
              >
                {rep.nombre}
              </button>
            ))}
          </div>
        </div>
      </div>

      <Card>
        <div className={dv.toolbar} style={{ paddingBottom: 'var(--space-3)', borderBottom: '1px solid var(--color-border)', marginBottom: 'var(--space-2)' }}>
          <div className={dv.searchWrap}>
            <Input
              type="search"
              placeholder="Buscar cliente o dirección..."
              aria-label="Buscar sucursales"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className={dv.segmented} style={{ overflowX: 'auto' }} role="tablist" aria-label="Filtrar por día">
            <button
              type="button"
              role="tab"
              aria-selected={dayFilter === 'TODOS'}
              onClick={() => setDayFilter('TODOS')}
              className={`${dv.segButton} ${dayFilter === 'TODOS' ? dv.segButtonActive : ''}`.trim()}
            >
              Todos
            </button>
            {diasOrdenados.map((dia) => (
              <button
                key={dia}
                type="button"
                role="tab"
                aria-selected={dayFilter === dia}
                onClick={() => setDayFilter(dia)}
                className={`${dv.segButton} ${dayFilter === dia ? dv.segButtonActive : ''}`.trim()}
              >
                {dia.substring(0, 3)}
              </button>
            ))}
          </div>
        </div>

        <div className={dv.tableWrap}>
          <table className={dv.table}>
            <thead>
              <tr>
                <th className={dv.center} style={{ width: 40 }}>
                  <input
                    type="checkbox"
                    aria-label="Seleccionar todas las sucursales"
                    checked={flatRows.length > 0 && selectedRows.size === flatRows.length}
                    onChange={toggleAllRows}
                  />
                </th>
                <th>Cliente / Sucursal</th>
                {diasOrdenados.map((dia) => (
                  <th key={dia} className={dv.center} style={{ width: 64 }}>
                    {dia.substring(0, 3)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {flatRows.map((row) => (
                <tr key={row.id}>
                  <td className={dv.center}>
                    <input
                      type="checkbox"
                      aria-label={`Seleccionar ${row.clienteNombre}`}
                      checked={selectedRows.has(row.id)}
                      onChange={() => toggleRowSelection(row.id)}
                    />
                  </td>
                  <td>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)' }}>
                      <div style={{ minWidth: 0 }}>
                        <div className={dv.primaryCell}>{row.clienteNombre}</div>
                        <div className={dv.mutedCell}>
                          <span className={`${dv.badge} ${dv.badgeMuted}`} style={{ marginRight: 6 }}>
                            {row.sucursalNombre}
                          </span>
                          {row.direccion}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={row.lat ? 'Editar ubicación GPS' : 'Agregar ubicación GPS'}
                        onClick={() =>
                          setEditingLocation({
                            clienteId: row.clienteId,
                            sucursalId: row.sucursalId,
                            lat: row.lat,
                            lng: row.lng,
                            address: row.direccion,
                          })
                        }
                        style={{ color: row.lat ? 'var(--color-success)' : 'var(--color-text-muted)' }}
                      >
                        <MapPin size={15} aria-hidden="true" />
                      </Button>
                    </div>
                  </td>
                  {diasOrdenados.map((dia) => {
                    const assignedDriverId = row.dias[dia];
                    const assignedDriver = repartidores.find((r) => r.id === assignedDriverId);
                    const isActiveDriver = assignedDriverId === selectedRepartidorId;
                    return (
                      <td key={dia} className={dv.center}>
                        <button
                          type="button"
                          onClick={() => handleCellClick(row.id, dia, assignedDriverId)}
                          title={assignedDriver ? `${assignedDriver.nombre} (clic para cambiar)` : 'Asignar repartidor activo'}
                          style={{
                            width: 30,
                            height: 30,
                            borderRadius: 'var(--radius-pill)',
                            border: assignedDriverId ? 'none' : '1px dashed var(--color-border-strong)',
                            backgroundColor: assignedDriverId
                              ? isActiveDriver
                                ? 'var(--color-brand-600)'
                                : 'var(--color-surface-muted)'
                              : 'transparent',
                            color: assignedDriverId
                              ? isActiveDriver
                                ? 'var(--color-brand-fg)'
                                : 'var(--color-text-muted)'
                              : 'transparent',
                            fontSize: '0.6875rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {assignedDriver ? getInitials(assignedDriver.nombre) : assignedDriverId ? '?' : '·'}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
              {flatRows.length === 0 && (
                <tr>
                  <td colSpan={2 + diasOrdenados.length} className={dv.empty}>
                    No se encontraron sucursales.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {selectedRows.size > 0 && (
        <div
          style={{
            position: 'fixed',
            bottom: 'calc(var(--bottom-nav-height) + var(--space-3))',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 55,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 'var(--space-3)',
            padding: 'var(--space-3) var(--space-4)',
            borderRadius: 'var(--radius-lg)',
            backgroundColor: '#082f49',
            color: '#f0f9ff',
            border: '1px solid #1e4254',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>
            {selectedRows.size} selec. → <strong>{activeDriver?.nombre || '—'}</strong>
          </span>
          <div className={dv.actionGroup}>
            {diasOrdenados.map((dia) => (
              <Button
                key={dia}
                size="sm"
                onClick={() => handleMassAssignDay(dia)}
                title={`Asignar ${dia}`}
              >
                {dia.substring(0, 1)}
              </Button>
            ))}
          </div>
          <Button variant="ghost" size="sm" onClick={() => setSelectedRows(new Set())} style={{ color: '#fca5a5' }}>
            Cancelar
          </Button>
        </div>
      )}

      {editingLocation && (
        <MapPickerModal
          initialLat={editingLocation.lat}
          initialLng={editingLocation.lng}
          initialAddress={editingLocation.address}
          onConfirm={handleSaveLocation}
          onClose={() => setEditingLocation(null)}
          title="Geolocalizar Sucursal"
        />
      )}
    </section>
  );
};

export default RutasView;
