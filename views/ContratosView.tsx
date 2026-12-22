import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Plus, Pencil, Trash2, ChevronDown, AlertTriangle } from 'lucide-react';
import { Contrato, Cliente, Producto, EstadoContrato, Servicio } from '../types';
import { Button, Card, Input } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';
import Modal from '../components/Modal';
import { useNotification } from '../context/NotificationContext';
import ContratoForm from '../components/ContratoForm';
import { getLocalDateString } from '../utils/dateUtils';

interface ContratosViewProps {
  contratos: Contrato[];
  clientes: Cliente[];
  productos: Producto[];
  servicios: Servicio[];
  addContrato: (contrato: Omit<Contrato, 'id'>) => void;
  updateContrato: (contrato: Contrato) => void;
  deleteContrato: (contratoId: string) => void;
}

const ContratosView: React.FC<ContratosViewProps> = ({
  contratos,
  clientes,
  productos,
  servicios,
  addContrato,
  updateContrato,
  deleteContrato,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingContrato, setEditingContrato] = useState<Partial<Contrato> | null>(null);
  const [filter, setFilter] = useState('');
  const [expandedClientIds, setExpandedClientIds] = useState<Set<string>>(new Set());
  const { showNotification } = useNotification();
  const [contratoParaBorrar, setContratoParaBorrar] = useState<Contrato | null>(null);

  const clientesMap = useMemo(() => new Map(clientes.map((c) => [c.id, c])), [clientes]);
  const productosMap = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const serviciosMap = useMemo(() => new Map(servicios.map((s) => [s.id, s])), [servicios]);

  const contratosAgrupados = useMemo(() => {
    const agrupados: Record<string, Contrato[]> = {};
    contratos.forEach((contrato) => {
      if (!agrupados[contrato.clienteId]) agrupados[contrato.clienteId] = [];
      agrupados[contrato.clienteId].push(contrato);
    });
    return Object.entries(agrupados)
      .map(([clienteId, contratosCliente]) => ({
        cliente: clientesMap.get(clienteId),
        contratos: contratosCliente.sort(
          (a, b) => new Date(b.fechaInicio).getTime() - new Date(a.fechaInicio).getTime()
        ),
      }))
      .filter((group) => group.cliente)
      .sort((a, b) => (a.cliente?.nombre || '').localeCompare(b.cliente?.nombre || ''));
  }, [contratos, clientesMap]);

  const filteredData = useMemo(() => {
    if (!filter) return contratosAgrupados;
    const term = filter.toLowerCase();
    return contratosAgrupados.filter((group) => group.cliente?.nombre.toLowerCase().includes(term));
  }, [contratosAgrupados, filter]);

  const handleSave = (contrato: Omit<Contrato, 'id'> | Contrato) => {
    try {
      if ('id' in contrato && contrato.id) {
        updateContrato(contrato as Contrato);
        showNotification('Contrato actualizado con éxito.', 'success');
      } else {
        addContrato(contrato as Omit<Contrato, 'id'>);
        showNotification('Contrato creado con éxito.', 'success');
      }
      setIsModalOpen(false);
    } catch (e) {
      showNotification('Error al guardar el contrato.', 'error');
      console.error(e);
    }
  };

  const openNewModal = useCallback(() => {
    setEditingContrato({
      fechaInicio: getLocalDateString(),
      estado: EstadoContrato.ACTIVO,
    });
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

  const toggleClientExpansion = (clienteId: string) => {
    setExpandedClientIds((prev) => {
      const next = new Set(prev);
      if (next.has(clienteId)) next.delete(clienteId);
      else next.add(clienteId);
      return next;
    });
  };

  return (
    <section className={dv.container} aria-label="Contratos de servicio">
      <div className={dv.toolbar}>
        <div className={dv.searchWrap}>
          <Input
            type="search"
            placeholder="Buscar por cliente..."
            aria-label="Buscar contratos por cliente"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
        <Button onClick={openNewModal}>
          <Plus size={16} aria-hidden="true" />
          <span>Nuevo contrato</span>
          <span className={dv.shortcut}>(Alt+N)</span>
        </Button>
      </div>

      <Card compact>
        <div className={dv.form} style={{ gap: 'var(--space-2)' }}>
          {filteredData.map(({ cliente, contratos: contratosCliente }) => {
            if (!cliente) return null;
            const isExpanded = expandedClientIds.has(cliente.id);
            return (
              <div
                key={cliente.id}
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: 'var(--color-surface)',
                  overflow: 'hidden',
                }}
              >
                <button
                  type="button"
                  onClick={() => toggleClientExpansion(cliente.id)}
                  aria-expanded={isExpanded}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 'var(--space-3)',
                    padding: 'var(--space-3) var(--space-4)',
                    border: 'none',
                    background: isExpanded ? 'var(--color-surface-muted)' : 'transparent',
                    color: 'var(--color-text)',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <div>
                    <div className={dv.primaryCell}>{cliente.nombre}</div>
                    <div className={dv.mutedCell}>{contratosCliente.length} contrato(s)</div>
                  </div>
                  <ChevronDown
                    size={16}
                    aria-hidden="true"
                    style={{
                      color: 'var(--color-text-muted)',
                      transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 140ms ease',
                    }}
                  />
                </button>

                {isExpanded && (
                  <div style={{ borderTop: '1px solid var(--color-border)', overflowX: 'auto' }}>
                    <table className={dv.table}>
                      <thead>
                        <tr>
                          <th>Servicio</th>
                          <th>Sucursal</th>
                          <th>Equipo</th>
                          <th>Inicio</th>
                          <th>Estado</th>
                          <th className={dv.right}>Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {contratosCliente.map((contrato) => {
                          const sucursal = cliente.sucursales.find((s) => s.id === contrato.sucursalId);
                          const servicio = serviciosMap.get(contrato.servicioId);
                          const isActive = contrato.estado === EstadoContrato.ACTIVO;
                          return (
                            <tr key={contrato.id}>
                              <td className={dv.primaryCell}>{servicio?.nombre || 'N/A'}</td>
                              <td>{sucursal?.nombre || 'Casa Central'}</td>
                              <td>{productosMap.get(contrato.productoId || '')?.nombre || '-'}</td>
                              <td className={dv.mono}>
                                {new Date(contrato.fechaInicio + 'T00:00:00').toLocaleDateString('es-AR')}
                              </td>
                              <td>
                                <span className={`${dv.badge} ${isActive ? dv.badgeSuccess : dv.badgeMuted}`}>
                                  {contrato.estado}
                                </span>
                              </td>
                              <td className={dv.right}>
                                <div className={dv.actionGroup}>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    aria-label="Editar contrato"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditingContrato(contrato);
                                      setIsModalOpen(true);
                                    }}
                                  >
                                    <Pencil size={14} aria-hidden="true" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    aria-label="Eliminar contrato"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setContratoParaBorrar(contrato);
                                    }}
                                  >
                                    <Trash2 size={14} aria-hidden="true" />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
          {filteredData.length === 0 && (
            <p className={dv.empty}>No se encontraron contratos con los filtros aplicados.</p>
          )}
        </div>
      </Card>

      {isModalOpen && (
        <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)}>
          <ContratoForm
            contrato={editingContrato || {}}
            clientes={clientes}
            productos={productos}
            servicios={servicios}
            onSave={handleSave}
            onClose={() => setIsModalOpen(false)}
          />
        </Modal>
      )}

      {contratoParaBorrar && (
        <Modal
          isOpen={!!contratoParaBorrar}
          onClose={() => setContratoParaBorrar(null)}
          title="Confirmar eliminación"
        >
          <div className={dv.form}>
            <div className={`${dv.banner} ${dv.bannerDanger}`}>
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
              <span>
                ¿Seguro que querés eliminar este contrato? No afectará facturas ya generadas, pero no se incluirá en futuras facturaciones.
              </span>
            </div>
            <div className={dv.formFooter}>
              <Button variant="secondary" onClick={() => setContratoParaBorrar(null)}>
                Cancelar
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  try {
                    deleteContrato(contratoParaBorrar.id);
                    showNotification('Contrato eliminado con éxito.', 'success');
                  } catch (e) {
                    showNotification('Error al eliminar el contrato.', 'error');
                    console.error(e);
                  }
                  setContratoParaBorrar(null);
                }}
              >
                Sí, eliminar
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
};

export default ContratosView;
