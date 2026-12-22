import React from 'react';
import { EmpresaSettings, Rol, CombinedMovement } from '../types';

export type PluginLoader<TProps = any> = () => Promise<{ default: React.ComponentType<TProps> }>;

export interface PluginSettingsProps {
  settings: EmpresaSettings;
  updateSettings: (newSettings: EmpresaSettings) => void;
}

/**
 * Named UI extension slots that plugins can inject into core views
 * without the core importing anything from a specific plugin.
 * Designed to support future integrations like AFIP/ARCA (e.g. "Emitir CAE").
 */
export type PluginActionSlotName =
  | 'factura.rowActions'
  | 'remito.actions'
  | 'cliente.actions';

export interface PluginActionSlotProps<TEntity = any> {
  entity: TEntity;
  settings: EmpresaSettings;
}

export interface AppPlugin {
  id: string;
  name: string;
  label: string;
  description?: string;
  icon: React.ReactElement;
  roles: Rol[];
  /** Explicit opt-in default. Always defaults to false if omitted. */
  defaultEnabled?: boolean;

  /** Lazy loaders (preferred — keeps disabled plugin code out of the main bundle). */
  loadComponent?: PluginLoader;
  loadDashboardWidget?: PluginLoader;
  loadSettingsComponent?: PluginLoader<PluginSettingsProps>;

  /** Legacy eager component fields (kept optional for backwards compatibility). */
  component?: React.ComponentType<any>;
  dashboardWidget?: React.ComponentType<any>;
  settingsComponent?: React.ComponentType<PluginSettingsProps>;

  /** Optional UI action slots injected into core views (e.g. AFIP/ARCA actions). */
  actionSlots?: Partial<Record<PluginActionSlotName, React.ComponentType<PluginActionSlotProps>>>;

  /** Optional custom enabled resolver (prefer unified pluginsConfig via core helper). */
  isEnabled?: (settings: EmpresaSettings) => boolean;

  /** Optional cash-flow movements injected into CajaView. */
  getCajaMovements?: (dataStore: any) => CombinedMovement[];
}
