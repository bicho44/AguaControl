import { describe, expect, it } from 'vitest';
import { getPluginConfig, isPluginEnabledById, updatePluginConfig } from './config';
import type { EmpresaSettings } from '../../../types';

describe('core/plugins/config', () => {
  it('defaults to false when plugin is not configured', () => {
    expect(isPluginEnabledById(undefined, 'soplado')).toBe(false);
    expect(isPluginEnabledById({ nombre: 'Test' }, 'soplado')).toBe(false);
    expect(isPluginEnabledById({ nombre: 'Test' }, 'notes', true)).toBe(true);
  });

  it('prefers unified pluginsConfig over legacy *Config key', () => {
    const settings: Partial<EmpresaSettings> = {
      sopladoConfig: { enabled: true, integratedWithPlant: false },
      pluginsConfig: { soplado: { enabled: false } },
    };
    expect(isPluginEnabledById(settings, 'soplado')).toBe(false);
  });

  it('falls back to legacy *Config key when unified entry is missing', () => {
    const settings: Partial<EmpresaSettings> = {
      proveedoresConfig: { enabled: true },
    };
    expect(isPluginEnabledById(settings, 'proveedores')).toBe(true);
  });

  it('merges legacy and unified config in getPluginConfig', () => {
    const settings: Partial<EmpresaSettings> = {
      sopladoConfig: { enabled: true, integratedWithPlant: true },
      pluginsConfig: { soplado: { enabled: true, integratedWithPlant: false } },
    };
    expect(getPluginConfig(settings, 'soplado')).toEqual({
      enabled: true,
      integratedWithPlant: false,
    });
  });

  it('keeps new plugins strictly under pluginsConfig without creating legacy keys', () => {
    const base: EmpresaSettings = { nombre: 'Aguas Puras' };
    const updated = updatePluginConfig(base, 'afip-arca', {
      enabled: true,
      puntoVenta: 3,
    });

    expect(updated.pluginsConfig?.['afip-arca']).toEqual({
      enabled: true,
      puntoVenta: 3,
    });
    expect((updated as Record<string, any>)['afip-arcaConfig']).toBeUndefined();
  });

  it('mirrors legacy *Config key for pre-existing legacy plugins', () => {
    const base: EmpresaSettings = { nombre: 'Aguas Puras' };
    const updated = updatePluginConfig(base, 'soplado', {
      enabled: true,
      integratedWithPlant: true,
    });

    expect(updated.pluginsConfig?.soplado).toEqual({
      enabled: true,
      integratedWithPlant: true,
    });
    expect(updated.sopladoConfig).toEqual({
      enabled: true,
      integratedWithPlant: true,
    });
  });
});
