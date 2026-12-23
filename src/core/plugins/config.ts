import { EmpresaSettings } from '../../../types';

export interface PluginConfigRecord {
  enabled?: boolean;
  [key: string]: any;
}

/**
 * Single source of truth to check whether a plugin is enabled.
 * Checks `settings.pluginsConfig[pluginId].enabled` first, then falls back
 * to legacy `settings[`${pluginId}Config`].enabled` for backwards compatibility.
 * Defaults to `false` (opt-in explicit).
 */
export const isPluginEnabledById = (
  settings: Partial<EmpresaSettings> | null | undefined,
  pluginId: string,
  defaultEnabled = false
): boolean => {
  if (!settings) return defaultEnabled;

  const unified = settings.pluginsConfig?.[pluginId];
  if (unified !== undefined && typeof unified.enabled === 'boolean') {
    return unified.enabled;
  }

  const legacyKey = `${pluginId}Config` as keyof EmpresaSettings;
  const legacy = settings[legacyKey] as PluginConfigRecord | undefined;
  if (legacy && typeof legacy.enabled === 'boolean') {
    return legacy.enabled;
  }

  return defaultEnabled;
};

/**
 * Reads a plugin's configuration object from the unified `pluginsConfig[pluginId]`
 * merged over any legacy `${pluginId}Config` values.
 */
export const getPluginConfig = <T extends PluginConfigRecord = PluginConfigRecord>(
  settings: Partial<EmpresaSettings> | null | undefined,
  pluginId: string
): T => {
  if (!settings) return {} as T;
  const legacyKey = `${pluginId}Config` as keyof EmpresaSettings;
  const legacy = (settings[legacyKey] as PluginConfigRecord | undefined) || {};
  const unified = settings.pluginsConfig?.[pluginId] || {};
  return {
    ...legacy,
    ...unified,
  } as T;
};

const LEGACY_MIRROR_PLUGINS = new Set(['soplado', 'proveedores']);

/**
 * Returns a new EmpresaSettings object with the plugin config updated in
 * `pluginsConfig[pluginId]`. Mirrors to legacy `${pluginId}Config` only for
 * pre-existing legacy plugins (`soplado`, `proveedores`) so new plugins like
 * `afip-arca` stay isolated under `pluginsConfig`.
 */
export const updatePluginConfig = <T extends EmpresaSettings>(
  settings: T,
  pluginId: string,
  patch: PluginConfigRecord
): T => {
  const merged = {
    ...getPluginConfig(settings, pluginId),
    ...patch,
  };
  const next: Record<string, any> = {
    ...settings,
    pluginsConfig: {
      ...(settings.pluginsConfig || {}),
      [pluginId]: merged,
    },
  };

  if (LEGACY_MIRROR_PLUGINS.has(pluginId)) {
    next[`${pluginId}Config`] = merged;
  }

  return next as T;
};
