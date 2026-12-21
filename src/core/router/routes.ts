import { View } from '../../../types';

/**
 * Single source of truth mapping internal View identifiers to clean URL paths.
 */
export const VIEW_TO_PATH: Record<string, string> = {
  dashboard: '/dashboard',
  caja: '/caja',
  remitos: '/remitos',
  clientes: '/clientes',
  cuentacorriente: '/cuenta-corriente',
  facturas: '/facturas',
  contratos: '/contratos',
  planillas: '/stock',
  stock_planta: '/stock/planta',
  rutas: '/rutas',
  productos: '/productos',
  servicios: '/servicios',
  usuarios: '/usuarios',
  importar: '/importar',
  settings: '/configuracion',
  logs: '/logs',
  my_profile: '/perfil',
  my_account: '/mi-cuenta',
};

const PATH_TO_VIEW: Record<string, View> = Object.entries(VIEW_TO_PATH).reduce(
  (acc, [view, path]) => {
    acc[path] = view as View;
    return acc;
  },
  {} as Record<string, View>
);

export const getPathFromView = (view: View): string => {
  if (view.startsWith('plugin_')) {
    const pluginId = view.slice('plugin_'.length);
    return `/plugins/${encodeURIComponent(pluginId)}`;
  }
  return VIEW_TO_PATH[view] || '/dashboard';
};

export const getViewFromPath = (pathname: string): View => {
  const normalized = pathname.replace(/\/+$/, '') || '/';

  if (normalized === '/') {
    return 'dashboard';
  }

  if (PATH_TO_VIEW[normalized]) {
    return PATH_TO_VIEW[normalized];
  }

  if (normalized.startsWith('/plugins/')) {
    const pluginSegment = normalized.slice('/plugins/'.length).split('/')[0];
    if (pluginSegment) {
      return `plugin_${decodeURIComponent(pluginSegment)}` as View;
    }
  }

  // Sub-paths fall back to their parent section (e.g. /remitos/nuevo -> remitos)
  const firstSegment = `/${normalized.split('/')[1] || ''}`;
  if (PATH_TO_VIEW[firstSegment]) {
    return PATH_TO_VIEW[firstSegment];
  }

  return 'dashboard';
};
