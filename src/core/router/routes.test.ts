import { describe, expect, it } from 'vitest';
import { getPathFromView, getViewFromPath } from './routes';

describe('core/router/routes', () => {
  it('maps core views to clean URL paths', () => {
    expect(getPathFromView('dashboard')).toBe('/dashboard');
    expect(getPathFromView('remitos')).toBe('/remitos');
    expect(getPathFromView('cuentacorriente')).toBe('/cuenta-corriente');
    expect(getPathFromView('settings')).toBe('/configuracion');
    expect(getPathFromView('my_profile')).toBe('/perfil');
  });

  it('maps plugin views to /plugins/:pluginId', () => {
    expect(getPathFromView('plugin_soplado')).toBe('/plugins/soplado');
    expect(getPathFromView('plugin_proveedores')).toBe('/plugins/proveedores');
    expect(getViewFromPath('/plugins/soplado')).toBe('plugin_soplado');
    expect(getViewFromPath('/plugins/proveedores/facturas')).toBe('plugin_proveedores');
  });

  it('resolves clean paths, trailing slashes, subpaths, and unknown paths', () => {
    expect(getViewFromPath('/')).toBe('dashboard');
    expect(getViewFromPath('/remitos')).toBe('remitos');
    expect(getViewFromPath('/remitos/')).toBe('remitos');
    expect(getViewFromPath('/remitos/nuevo')).toBe('remitos');
    expect(getViewFromPath('/stock/planta')).toBe('stock_planta');
    expect(getViewFromPath('/ruta-inexistente')).toBe('dashboard');
  });
});
