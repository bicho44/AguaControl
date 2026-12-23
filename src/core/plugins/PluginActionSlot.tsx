import React from 'react';
import { getPluginSlotActions } from '../../../plugins';
import { PluginActionSlotName } from '../../../plugins/types';
import { EmpresaSettings } from '../../../types';
import PluginErrorBoundary from '../../../components/PluginErrorBoundary';

export interface PluginActionSlotProps<TEntity = any> {
  slot: PluginActionSlotName;
  entity: TEntity;
  settings: Partial<EmpresaSettings> | null | undefined;
  onError?: (error: Error, info: React.ErrorInfo, pluginId: string) => void;
}

/**
 * Renders action components injected by enabled plugins for a given core slot
 * (e.g. `factura.rowActions`, `remito.actions`, `cliente.actions`).
 * Ready for plugins like `afip-arca` without modifying core views again.
 */
export function PluginActionSlot<TEntity = any>({
  slot,
  entity,
  settings,
  onError,
}: PluginActionSlotProps<TEntity>) {
  const actions = getPluginSlotActions(slot, settings);
  if (actions.length === 0) return null;

  return (
    <>
      {actions.map(({ pluginId, Component }) => (
        <PluginErrorBoundary
          key={`${pluginId}-${slot}`}
          pluginName={pluginId}
          onCatch={(error, info) => {
            if (onError) onError(error, info, pluginId);
            else console.error(`Plugin slot error [${pluginId}:${slot}]`, error);
          }}
        >
          <Component entity={entity} settings={settings as EmpresaSettings} />
        </PluginErrorBoundary>
      ))}
    </>
  );
}

export default PluginActionSlot;
