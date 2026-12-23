import React from 'react';
import { Card } from '../../src/shared/ui';
import dv from '../../src/shared/ui/DataView.module.css';
import { getPluginConfig, updatePluginConfig } from '../../src/core/plugins/config';
import { PluginSettingsProps } from '../types';

const SopladoSettings: React.FC<PluginSettingsProps> = ({ settings, updateSettings }) => {
  const storedConfig = getPluginConfig<{ enabled?: boolean; integratedWithPlant?: boolean; integrationEnabled?: boolean }>(settings, 'soplado');
  const config = {
    enabled: storedConfig.enabled === true,
    integratedWithPlant: storedConfig.integratedWithPlant ?? storedConfig.integrationEnabled === true,
  };

  const handleChange = (field: string, value: any) => {
    updateSettings(updatePluginConfig(settings, 'soplado', { [field]: value }));
  };

  return (
    <Card title="Configuración de Soplado">
      <div className={dv.form}>
        <label className={`${dv.banner} ${dv.bannerInfo}`} style={{ cursor: 'pointer', alignItems: 'center' }}>
          <input
            type="checkbox"
            id="sopladoEnabled"
            checked={config.enabled}
            onChange={(e) => handleChange('enabled', e.target.checked)}
            style={{ width: 16, height: 16, accentColor: 'var(--color-brand-600)' }}
          />
          <div>
            <strong>Habilitar plugin de Soplado</strong>
            <div className={dv.mutedCell}>Activa el módulo de producción de bidones descartables.</div>
          </div>
        </label>

        {config.enabled && (
          <div className={dv.form} style={{ paddingLeft: 'var(--space-4)' }}>
            <label className={`${dv.banner} ${dv.bannerSuccess}`} style={{ cursor: 'pointer', alignItems: 'center' }}>
              <input
                type="checkbox"
                id="integratedWithPlant"
                checked={config.integratedWithPlant}
                onChange={(e) => handleChange('integratedWithPlant', e.target.checked)}
                style={{ width: 16, height: 16, accentColor: 'var(--color-brand-600)' }}
              />
              <div>
                <strong>Integración con stock de planta</strong>
                <div className={dv.mutedCell}>
                  Las entregas a &ldquo;Planta&rdquo; sumarán automáticamente al stock de productos descartables.
                </div>
              </div>
            </label>

            <div className={dv.banner}>
              <div>
                <strong>Alertas de stock</strong>
                <div className={dv.mutedCell}>
                  Las alertas de stock bajo se muestran en el Dashboard cuando una preforma cae por debajo del punto de reposición.
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
};

export default SopladoSettings;
