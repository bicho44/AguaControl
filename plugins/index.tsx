import React from 'react';
import { AppPlugin, PluginActionSlotName, PluginActionSlotProps, PluginSettingsProps } from './types';
import { EmpresaSettings } from '../types';
import { isPluginEnabledById } from '../src/core/plugins/config';

// Discover plugin manifests only. Heavy plugin UIs are loaded lazily via loadComponent/loadDashboardWidget/loadSettingsComponent.
// @ts-ignore
const modules = import.meta.glob('./*/index.tsx', { eager: true });

export const plugins: AppPlugin[] = Object.values(modules)
  .map((module: any) => module.default)
  .filter((plugin): plugin is AppPlugin => {
    const isValid = plugin && typeof plugin.id === 'string' && typeof plugin.name === 'string';
    if (!isValid && plugin) {
      console.warn('Plugin inválido detectado y omitido:', plugin);
    }
    return isValid;
  });

/**
 * Single source of truth to determine whether a plugin is enabled.
 * Always defaults to `false` (explicit opt-in) unless the plugin declares `defaultEnabled: true`.
 */
export const isPluginEnabled = (plugin: AppPlugin, settings: Partial<EmpresaSettings> | null | undefined): boolean => {
  return isPluginEnabledById(settings, plugin.id, plugin.defaultEnabled ?? false);
};

export const getPluginById = (pluginId: string): AppPlugin | undefined =>
  plugins.find(p => p.id === pluginId);

// Cached React.lazy wrappers so React does not remount plugin trees on re-renders
const componentCache = new Map<string, React.ComponentType<any>>();
const widgetCache = new Map<string, React.ComponentType<any>>();
const settingsCache = new Map<string, React.ComponentType<PluginSettingsProps>>();

export const getPluginComponent = (plugin: AppPlugin): React.ComponentType<any> | null => {
  if (plugin.component) return plugin.component;
  if (!plugin.loadComponent) return null;
  if (!componentCache.has(plugin.id)) {
    componentCache.set(plugin.id, React.lazy(plugin.loadComponent));
  }
  return componentCache.get(plugin.id)!;
};

export const hasPluginDashboardWidget = (plugin: AppPlugin): boolean =>
  Boolean(plugin.dashboardWidget || plugin.loadDashboardWidget);

export const getPluginDashboardWidget = (plugin: AppPlugin): React.ComponentType<any> | null => {
  if (plugin.dashboardWidget) return plugin.dashboardWidget;
  if (!plugin.loadDashboardWidget) return null;
  if (!widgetCache.has(plugin.id)) {
    widgetCache.set(plugin.id, React.lazy(plugin.loadDashboardWidget));
  }
  return widgetCache.get(plugin.id)!;
};

export const hasPluginSettingsComponent = (plugin: AppPlugin): boolean =>
  Boolean(plugin.settingsComponent || plugin.loadSettingsComponent);

export const getPluginSettingsComponent = (plugin: AppPlugin): React.ComponentType<PluginSettingsProps> | null => {
  if (plugin.settingsComponent) return plugin.settingsComponent;
  if (!plugin.loadSettingsComponent) return null;
  if (!settingsCache.has(plugin.id)) {
    settingsCache.set(plugin.id, React.lazy(plugin.loadSettingsComponent));
  }
  return settingsCache.get(plugin.id)!;
};

/**
 * Returns all action slot components registered by enabled plugins for a given core slot.
 */
export const getPluginSlotActions = (
  slot: PluginActionSlotName,
  settings: Partial<EmpresaSettings> | null | undefined
): Array<{ pluginId: string; Component: React.ComponentType<PluginActionSlotProps> }> => {
  return plugins
    .filter(plugin => isPluginEnabled(plugin, settings) && plugin.actionSlots?.[slot])
    .map(plugin => ({
      pluginId: plugin.id,
      Component: plugin.actionSlots![slot]!,
    }));
};

export default plugins;
