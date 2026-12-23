import React from 'react';
import { AlertTriangle, ArrowRight, Plus } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { Button, Card } from '../../src/shared/ui';
import dv from '../../src/shared/ui/DataView.module.css';
import { Rol } from '../../types';
import { useDataStore } from '../../hooks/useDataStore';
import { isPluginEnabledById } from '../../src/core/plugins/config';
import { getLocalDateString } from '../../utils/dateUtils';

interface SopladoDashboardWidgetProps {
  onAction?: (type: 'produccion' | 'entrega') => void;
}

const SopladoDashboardWidget: React.FC<SopladoDashboardWidgetProps> = ({ onAction }) => {
  const { user } = useAuth();
  const {
    empresaSettings,
    preformas,
    produccionSoplado: produccion,
    entregasSoplado: entregas,
  } = useDataStore();

  const isSoplador = user?.rol === Rol.SOPLADOR;

  if (!isPluginEnabledById(empresaSettings, 'soplado')) return null;

  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - i);
    return getLocalDateString(d);
  }).reverse();

  const chartData = last7Days.map(date => {
    const prod = produccion
      .filter(p => p.fecha === date)
      .reduce((sum, p) => sum + p.cantidadProducida, 0);
    const ent = entregas
      .filter(e => e.fecha === date)
      .reduce((sum, e) => sum + e.cantidad, 0);
    return {
      name: date.split('-').slice(1).join('/'),
      Producción: prod,
      Entregas: ent,
    };
  });

  const lowStockPreformas = preformas.filter(p => p.stockActual <= p.puntoReposicion);

  return (
    <div className={dv.container}>
      {isSoplador && (
        <div className={dv.grid2}>
          <Button
            size="lg"
            fullWidth
            onClick={() => onAction?.('produccion')}
          >
            <Plus size={18} aria-hidden="true" />
            <span>Cargar Soplado</span>
          </Button>
          <Button
            variant="secondary"
            size="lg"
            fullWidth
            onClick={() => onAction?.('entrega')}
          >
            <ArrowRight size={18} aria-hidden="true" />
            <span>Registrar Entrega</span>
          </Button>
        </div>
      )}

      {lowStockPreformas.length > 0 && (
        <div className={`${dv.banner} ${dv.bannerDanger}`} role="alert" style={{ flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <AlertTriangle size={16} aria-hidden="true" />
            <strong>Alerta de Stock Crítico</strong>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {lowStockPreformas.map(p => (
              <p key={p.id} style={{ margin: 0 }}>
                <strong>{p.color} ({p.peso}g)</strong>: Quedan solo {p.stockActual} unidades.
              </p>
            ))}
          </div>
        </div>
      )}

      <Card title="Evolución de Soplado (7 días)">
        <div style={{ height: 260, marginTop: 'var(--space-3)' }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: 'var(--color-text-muted)' }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: 'var(--color-text-muted)' }} />
              <Tooltip
                contentStyle={{ borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)', backgroundColor: 'var(--color-surface)' }}
                cursor={{ fill: 'rgba(2, 132, 199, 0.06)' }}
              />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
              <Bar dataKey="Producción" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Entregas" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
};

export default SopladoDashboardWidget;
