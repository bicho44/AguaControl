import React from 'react';
import { isPluginEnabledById, updatePluginConfig } from '../../src/core/plugins/config';
import dv from '../../src/shared/ui/DataView.module.css';
import { PluginSettingsProps } from '../types';

export const ProveedoresSettings: React.FC<PluginSettingsProps> = ({ settings, updateSettings }) => {
  const isEnabled = isPluginEnabledById(settings, 'proveedores');

  const handleToggle = () => {
    updateSettings(updatePluginConfig(settings, 'proveedores', { enabled: !isEnabled }));
  };

  return (
    <div className={dv.form}>
      <label className={`${dv.banner} ${isEnabled ? dv.bannerInfo : ''}`} style={{ cursor: 'pointer', alignItems: 'center' }}>
        <input
          type="checkbox"
          checked={isEnabled}
          onChange={handleToggle}
          style={{ width: 16, height: 16, accentColor: 'var(--color-brand-600)' }}
        />
        <div>
          <strong>Módulo de Proveedores</strong>
          <div className={dv.mutedCell}>
            Gestión de facturas y pagos (separa la gestión de gastos fijos).
          </div>
        </div>
      </label>

      {isEnabled && (
        <div className={dv.mutedCell}>
          El módulo está activado. Podés acceder desde el menú lateral para gestionar proveedores, facturas de compra y pagos.
        </div>
      )}
    </div>
  );
};
