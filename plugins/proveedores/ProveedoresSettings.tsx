import React, { useState } from 'react';
import { Eye, EyeOff, Sparkles, ShieldAlert } from 'lucide-react';
import { getPluginConfig, isPluginEnabledById, updatePluginConfig } from '../../src/core/plugins/config';
import { Input, Select } from '../../src/shared/ui';
import dv from '../../src/shared/ui/DataView.module.css';
import { PluginSettingsProps } from '../types';
import { OCR_PRESETS, OcrConfig, normalizeOcrConfig } from './ocrConfig';

function detectPresetId(config: OcrConfig): string {
  if (config.provider === 'gemini') return 'gemini';
  const match = OCR_PRESETS.find(
    (p) => p.provider === 'openai_compatible' && p.baseUrl && config.baseUrl?.startsWith(p.baseUrl)
  );
  return match ? match.id : 'custom';
}

export const ProveedoresSettings: React.FC<PluginSettingsProps> = ({ settings, updateSettings }) => {
  const isEnabled = isPluginEnabledById(settings, 'proveedores');
  const pluginConfig = getPluginConfig<{ enabled?: boolean; ocr?: OcrConfig }>(settings, 'proveedores');
  const ocrConfig = normalizeOcrConfig(pluginConfig.ocr);
  const [showApiKey, setShowApiKey] = useState(false);

  const selectedPresetId = detectPresetId(ocrConfig);
  const selectedPreset = OCR_PRESETS.find((p) => p.id === selectedPresetId) || OCR_PRESETS[0];

  const handleToggle = () => {
    updateSettings(updatePluginConfig(settings, 'proveedores', { enabled: !isEnabled }));
  };

  const updateOcr = (patch: Partial<OcrConfig>) => {
    const nextOcr: OcrConfig = {
      ...ocrConfig,
      ...patch,
    };
    updateSettings(updatePluginConfig(settings, 'proveedores', { ocr: nextOcr }));
  };

  const handlePresetChange = (presetId: string) => {
    const preset = OCR_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    updateOcr({
      provider: preset.provider,
      baseUrl: preset.baseUrl,
      model: preset.model,
    });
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
        <>
          <div className={dv.mutedCell}>
            El módulo está activado. Podés acceder desde el menú lateral para gestionar proveedores, facturas de compra y pagos.
          </div>

          <section
            aria-label="Motor OCR (Ojo Mágico)"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-3)',
              padding: 'var(--space-4)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--color-border)',
              backgroundColor: 'var(--color-surface-muted)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <Sparkles size={16} aria-hidden="true" style={{ color: 'var(--color-brand-600)' }} />
              <strong style={{ fontSize: 'var(--text-sm)' }}>Motor OCR (Ojo Mágico)</strong>
            </div>

            <div className={dv.mutedCell}>
              Elegí el proveedor y modelo de visión que quieras usar para leer facturas (Gemini, Grok, Qwen, Llama, OpenRouter, Ollama local o cualquier endpoint compatible con OpenAI Vision).
            </div>

            <Select
              label="Proveedor / Preset"
              value={selectedPresetId}
              onChange={(e) => handlePresetChange(e.target.value)}
              options={OCR_PRESETS.map((preset) => ({
                value: preset.id,
                label: preset.label,
              }))}
            />

            <div className={dv.mutedCell} style={{ fontSize: 'var(--text-xs)' }}>
              {selectedPreset.hint}
            </div>

            {ocrConfig.provider === 'openai_compatible' && (
              <Input
                label="URL Base del Endpoint"
                type="url"
                placeholder="https://openrouter.ai/api/v1"
                value={ocrConfig.baseUrl || ''}
                onChange={(e) => updateOcr({ baseUrl: e.target.value })}
              />
            )}

            <Input
              label="Modelo"
              type="text"
              placeholder={ocrConfig.provider === 'gemini' ? 'gemini-3.1-flash-lite' : 'qwen/qwen2.5-vl-72b-instruct'}
              value={ocrConfig.model || ''}
              onChange={(e) => updateOcr({ model: e.target.value })}
            />

            <div style={{ position: 'relative' }}>
              <Input
                label="API Key (opcional)"
                type={showApiKey ? 'text' : 'password'}
                placeholder={
                  ocrConfig.provider === 'gemini'
                    ? 'Dejar vacío para usar GEMINI_API_KEY del servidor'
                    : 'Dejar vacío para usar OCR_API_KEY del servidor (o local sin clave)'
                }
                value={ocrConfig.apiKey || ''}
                onChange={(e) => updateOcr({ apiKey: e.target.value })}
                style={{ paddingRight: '2.5rem' }}
              />
              <button
                type="button"
                onClick={() => setShowApiKey((prev) => !prev)}
                aria-label={showApiKey ? 'Ocultar API Key' : 'Mostrar API Key'}
                style={{
                  position: 'absolute',
                  right: '0.5rem',
                  bottom: '0.45rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--color-text-muted)',
                  cursor: 'pointer',
                  padding: '0.25rem',
                }}
              >
                {showApiKey ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 'var(--space-2)',
                fontSize: 'var(--text-xs)',
                color: 'var(--color-warning)',
                backgroundColor: 'var(--color-warning-bg)',
                padding: 'var(--space-2) var(--space-3)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid color-mix(in srgb, var(--color-warning) 30%, transparent)',
              }}
            >
              <ShieldAlert size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                Si cargás una API Key acá, se guarda en <code>settings/empresa</code> de este proyecto Firebase (legible por usuarios autenticados). Para mayor seguridad, dejala vacía y configurala como variable de entorno en Vercel.
              </span>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
