import React, { useState } from 'react';
import {
  Cog,
  Receipt,
  RefreshCw,
  Puzzle,
  MapPin,
  Trash2,
  Upload,
  Plus,
} from 'lucide-react';
import { EmpresaSettings, Telefono, TipoTelefono, CondicionIVA, CausaRecambio } from '../types';
import { useNotification } from '../context/NotificationContext';
import MapPickerModal from '../components/MapPickerModal';
import { Button, Card, Input, Select } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';
import styles from './SettingsView.module.css';
import plugins, { getPluginSettingsComponent, hasPluginSettingsComponent, isPluginEnabled } from '../plugins';
import { updatePluginConfig } from '../src/core/plugins/config';

interface SettingsViewProps {
  settings: EmpresaSettings;
  updateSettings: (settings: EmpresaSettings) => void;
  causasRecambio: CausaRecambio[];
  addCausaRecambio: (causa: Omit<CausaRecambio, 'id'>) => Promise<void>;
  deleteCausaRecambio: (id: string) => Promise<void>;
}

const formatCuit = (value: string = '') => {
  const digits = value.replace(/\D/g, '').substring(0, 11);
  let formatted = '';
  if (digits.length > 0) formatted += digits.substring(0, 2);
  if (digits.length > 2) formatted += '-' + digits.substring(2, 10);
  if (digits.length > 10) formatted += '-' + digits.substring(10, 11);
  return formatted;
};

const unformatCuit = (value: string = '') => value.replace(/\D/g, '');

const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  updateSettings,
  causasRecambio,
  addCausaRecambio,
  deleteCausaRecambio,
}) => {
  const [activeTab, setActiveTab] = useState<'general' | 'afip' | 'recambios' | 'plugins'>('general');
  const [formData, setFormData] = useState<EmpresaSettings>(settings);
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [newCausa, setNewCausa] = useState({ nombre: '', esPerdidaStock: false });
  const { showNotification } = useNotification();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === 'cuit' ? unformatCuit(value) : name === 'iibb' ? value.replace(/\D/g, '') : value,
    }));
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          const MAX_WIDTH = 250;
          const MAX_HEIGHT = 250;

          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);

          const dataUrl = canvas.toDataURL('image/png');
          setFormData(prev => ({ ...prev, logo: dataUrl }));
        };
        img.src = ev.target?.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleTelefonoChange = (i: number, f: keyof Telefono, v: string) => {
    const newTels = [...(formData.telefonos || [])];
    newTels[i] = { ...newTels[i], [f]: v };
    setFormData(prev => ({ ...prev, telefonos: newTels }));
  };

  const handleEmailChange = (i: number, v: string) => {
    const newEmails = [...(formData.emails || [])];
    newEmails[i] = v;
    setFormData(prev => ({ ...prev, emails: newEmails }));
  };

  const handleAfipChange = (field: string, value: any) => {
    setFormData(prev => ({
      ...prev,
      afipConfig: {
        ...prev.afipConfig,
        enabled: prev.afipConfig?.enabled ?? false,
        [field]: value,
      },
    }));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, field: 'cert' | 'key') => {
    if (e.target.files && e.target.files[0]) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const content = ev.target?.result as string;
        handleAfipChange(field, content);
        showNotification(`Archivo ${field === 'cert' ? 'Certificado' : 'Llave'} cargado.`, 'success');
      };
      reader.readAsText(e.target.files[0]);
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    updateSettings(formData);
    showNotification('Configuración guardada.', 'success');
  };

  const handleTogglePlugin = (pluginId: string) => {
    const plugin = plugins.find(p => p.id === pluginId);
    if (!plugin) return;
    const currentStatus = isPluginEnabled(plugin, formData);
    const newStatus = !currentStatus;

    const updatedFormData = updatePluginConfig(formData, pluginId, { enabled: newStatus });

    setFormData(updatedFormData);
    updateSettings(updatedFormData);
    showNotification(
      `${plugin.name} ${newStatus ? 'activado' : 'desactivado'} correctamente.`,
      'success'
    );
  };

  const handleAddCausa = async () => {
    if (!newCausa.nombre) return;
    await addCausaRecambio(newCausa);
    setNewCausa({ nombre: '', esPerdidaStock: false });
    showNotification('Causa de recambio agregada.', 'success');
  };

  const tabs: Array<{ id: 'general' | 'afip' | 'recambios' | 'plugins'; label: string; icon: React.ReactNode }> = [
    { id: 'general', label: 'General', icon: <Cog size={14} /> },
    { id: 'afip', label: 'AFIP', icon: <Receipt size={14} /> },
    { id: 'recambios', label: 'Recambios', icon: <RefreshCw size={14} /> },
    { id: 'plugins', label: 'Plugins', icon: <Puzzle size={14} /> },
  ];

  return (
    <div className={dv.container}>
      <div className={dv.headerRow}>
        <div>
          <h1 className={dv.title}>Configuración</h1>
          <p className={dv.subtitle}>Datos de la empresa, facturación electrónica, recambios y módulos</p>
        </div>

        <div className={dv.segmented} role="tablist" aria-label="Secciones de configuración">
          {tabs.map(tab => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`${dv.segButton} ${activeTab === tab.id ? dv.segButtonActive : ''}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'general' && (
        <div className={styles.stack}>
          <Card title="Identidad visual y ubicación">
            <div className={styles.identityGrid}>
              <div className={styles.logoBox}>
                <div className={styles.logoFrame}>
                  {formData.logo ? (
                    <img src={formData.logo} className={styles.logoImg} alt="Logo de la empresa" />
                  ) : (
                    <span className={styles.logoPlaceholder}>Sin logo</span>
                  )}
                </div>
                <label className={styles.fileButton}>
                  <Upload size={14} />
                  Subir logo
                  <input type="file" className={styles.hiddenInput} accept="image/*" onChange={handleLogoChange} />
                </label>
              </div>

              <div className={styles.stack}>
                <Input label="Razón Social / Nombre Legal" name="nombre" value={formData.nombre || ''} onChange={handleChange} required />
                <Input label="Nombre de Fantasía" name="nombreFantasia" value={formData.nombreFantasia || ''} onChange={handleChange} />
                <div className={styles.addressRow}>
                  <Input label="Dirección Fábrica / Depósito" name="direccion" value={formData.direccion || ''} onChange={handleChange} />
                  <Button
                    type="button"
                    variant={formData.lat ? 'primary' : 'secondary'}
                    onClick={() => setIsMapOpen(true)}
                    title="Ubicar en mapa"
                    aria-label="Ubicar dirección en mapa"
                  >
                    <MapPin size={16} />
                  </Button>
                </div>
              </div>
            </div>
          </Card>

          <Card title="Datos fiscales">
            <div className={dv.grid3}>
              <Input label="CUIT" name="cuit" value={formatCuit(formData.cuit)} onChange={handleChange} />
              <Select
                label="Condición IVA"
                name="condicionIVA"
                value={formData.condicionIVA || ''}
                onChange={handleChange}
                options={[{ value: '', label: 'Seleccionar...' }, ...Object.values(CondicionIVA).map(v => ({ value: v, label: v }))]}
              />
              <Input label="Ingresos Brutos" name="iibb" value={formData.iibb || ''} onChange={handleChange} />
            </div>
          </Card>

          <Card title="Contacto y canales">
            <div className={dv.grid2}>
              <div className={styles.listCol}>
                <p className={styles.sectionLabel}>Teléfonos de la empresa</p>
                {(formData.telefonos || []).map((tel, i) => (
                  <div key={i} className={styles.telRow}>
                    <Select
                      value={tel.tipo}
                      onChange={(e) => handleTelefonoChange(i, 'tipo', e.target.value)}
                      options={Object.values(TipoTelefono).map(t => ({ value: t, label: t }))}
                    />
                    <Input value={tel.numero} onChange={(e) => handleTelefonoChange(i, 'numero', e.target.value)} />
                    <Button
                      variant="danger"
                      size="sm"
                      aria-label="Eliminar teléfono"
                      onClick={() => setFormData({ ...formData, telefonos: formData.telefonos?.filter((_, idx) => idx !== i) })}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>
                ))}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setFormData({ ...formData, telefonos: [...(formData.telefonos || []), { tipo: TipoTelefono.CEL, numero: '' }] })}
                >
                  <Plus size={14} /> Agregar teléfono
                </Button>
              </div>

              <div className={styles.listCol}>
                <p className={styles.sectionLabel}>Correos electrónicos</p>
                {(formData.emails || []).map((email, i) => (
                  <div key={i} className={styles.emailRow}>
                    <Input value={email} onChange={(e) => handleEmailChange(i, e.target.value)} />
                    <Button
                      variant="danger"
                      size="sm"
                      aria-label="Eliminar correo"
                      onClick={() => setFormData({ ...formData, emails: formData.emails?.filter((_, idx) => idx !== i) })}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>
                ))}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setFormData({ ...formData, emails: [...(formData.emails || []), ''] })}
                >
                  <Plus size={14} /> Agregar email
                </Button>
              </div>
            </div>
          </Card>

          <Card title="Datos para factura y pagos">
            <div className={dv.grid3}>
              <Input label="Banco" name="banco" value={formData.banco || ''} onChange={handleChange} />
              <Input label="CBU / CVU" name="cbu" value={formData.cbu || ''} onChange={handleChange} />
              <Input label="Alias" name="alias" value={formData.alias || ''} onChange={handleChange} />
            </div>
            <div style={{ marginTop: 'var(--space-3)' }}>
              <label htmlFor="observacionesFactura" className={styles.sectionLabel} style={{ display: 'block', marginBottom: 6 }}>
                Pie de página de factura (términos, horarios, etc.)
              </label>
              <textarea
                id="observacionesFactura"
                name="observacionesFactura"
                value={formData.observacionesFactura || ''}
                onChange={handleChange}
                rows={3}
                className={dv.textarea}
                style={{ minHeight: '5rem', fontFamily: 'var(--font-sans)', fontSize: 'var(--text-sm)' }}
              />
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'afip' && (
        <Card title="Integración AFIP (Facturación y Padrón)">
          <div className={styles.stack}>
            <div className={styles.afipToggle}>
              <input
                type="checkbox"
                id="afipEnabled"
                checked={formData.afipConfig?.enabled || false}
                onChange={(e) => handleAfipChange('enabled', e.target.checked)}
                className={styles.checkbox}
              />
              <div>
                <label htmlFor="afipEnabled" className={styles.afipToggleTitle}>
                  Habilitar conexión con AFIP
                </label>
                <p className={styles.afipToggleDesc}>
                  Permite consultar padrón A13 y preparar facturación electrónica.
                </p>
              </div>
            </div>

            {formData.afipConfig?.enabled && (
              <div className={styles.stack}>
                <Input
                  label="URL del Backend / API (Middleware)"
                  value={formData.afipConfig?.apiUrl || ''}
                  onChange={(e) => handleAfipChange('apiUrl', e.target.value)}
                  placeholder="Ej: https://tu-app.vercel.app/api/afip"
                  helperText="Si usás Vercel Functions, suele ser /api/afip."
                />

                <div className={dv.grid2}>
                  <div className={styles.dropBox}>
                    <div className={styles.dropHeader}>
                      <span className={styles.sectionLabel}>Certificado (.crt)</span>
                      {formData.afipConfig?.cert && <span className={`${dv.badge} ${dv.badgeSuccess}`}>Cargado</span>}
                    </div>
                    <label className={styles.fileButton}>
                      <Upload size={14} /> Subir archivo .CRT
                      <input type="file" accept=".crt,.pem" className={styles.hiddenInput} onChange={(e) => handleFileUpload(e, 'cert')} />
                    </label>
                    <textarea
                      value={formData.afipConfig?.cert || ''}
                      onChange={(e) => handleAfipChange('cert', e.target.value)}
                      className={styles.certTextarea}
                      placeholder="-----BEGIN CERTIFICATE-----..."
                    />
                  </div>

                  <div className={styles.dropBox}>
                    <div className={styles.dropHeader}>
                      <span className={styles.sectionLabel}>Llave privada (.key)</span>
                      {formData.afipConfig?.key && <span className={`${dv.badge} ${dv.badgeSuccess}`}>Cargado</span>}
                    </div>
                    <label className={styles.fileButton}>
                      <Upload size={14} /> Subir archivo .KEY
                      <input type="file" accept=".key" className={styles.hiddenInput} onChange={(e) => handleFileUpload(e, 'key')} />
                    </label>
                    <textarea
                      value={formData.afipConfig?.key || ''}
                      onChange={(e) => handleAfipChange('key', e.target.value)}
                      className={styles.certTextarea}
                      placeholder="-----BEGIN PRIVATE KEY-----..."
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      {activeTab === 'recambios' && (
        <Card title="Gestión de recambios">
          <div className={styles.stack}>
            <div className={styles.causaForm}>
              <Input
                label="Nueva causa (ej: Envase roto)"
                value={newCausa.nombre}
                onChange={(e) => setNewCausa({ ...newCausa, nombre: e.target.value })}
              />
              <label className={dv.checkRow} style={{ paddingBottom: 8 }}>
                <input
                  type="checkbox"
                  checked={newCausa.esPerdidaStock}
                  onChange={(e) => setNewCausa({ ...newCausa, esPerdidaStock: e.target.checked })}
                  className={styles.checkbox}
                />
                ¿Es pérdida de stock?
              </label>
              <Button type="button" onClick={handleAddCausa} variant="primary">
                <Plus size={14} /> Agregar causa
              </Button>
            </div>

            <div className={styles.listCol}>
              <p className={styles.sectionLabel}>Causas configuradas</p>
              <div className={dv.grid2}>
                {causasRecambio.map((causa) => (
                  <div key={causa.id} className={styles.causaItem}>
                    <div>
                      <p className={styles.causaName}>{causa.nombre}</p>
                      <p className={styles.causaMeta}>
                        {causa.esPerdidaStock ? 'Descuenta stock (pérdida)' : 'Recuperable (solo líquido)'}
                      </p>
                    </div>
                    <Button
                      variant="danger"
                      size="sm"
                      aria-label={`Eliminar ${causa.nombre}`}
                      onClick={() => deleteCausaRecambio(causa.id)}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Card>
      )}

      {activeTab === 'plugins' && (
        <div className={styles.stack}>
          <div className={`${dv.banner} ${dv.bannerInfo}`}>
            <div>
              <strong>Centro de control de plugins</strong>
              <p style={{ margin: '2px 0 0' }}>
                Activá o desactivá módulos de forma independiente. Esto actualiza menús, widgets y automatizaciones sin alterar tus datos.
              </p>
            </div>
          </div>

          <div className={dv.grid2}>
            {plugins.map(plugin => {
              const isEnabled = isPluginEnabled(plugin, formData);
              const SettingsComp = isEnabled && hasPluginSettingsComponent(plugin)
                ? getPluginSettingsComponent(plugin)
                : null;

              return (
                <Card key={plugin.id}>
                  <div className={styles.pluginHeader}>
                    <div className={styles.pluginTitleRow}>
                      <div className={`${styles.pluginIcon} ${isEnabled ? styles.pluginIconActive : ''}`}>
                        {plugin.icon}
                      </div>
                      <div>
                        <h3 className={styles.pluginName}>{plugin.name}</h3>
                        <p className={styles.pluginId}>ID: {plugin.id}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={isEnabled}
                      aria-label={`Alternar ${plugin.name}`}
                      onClick={() => handleTogglePlugin(plugin.id)}
                      className={`${styles.switch} ${isEnabled ? styles.switchActive : ''}`}
                    >
                      <span className={styles.switchKnob} />
                    </button>
                  </div>

                  <p className={styles.pluginDesc}>
                    {plugin.description || 'Mini-aplicación adicional para expandir la funcionalidad operativa actual.'}
                  </p>

                  {isEnabled && SettingsComp && (
                    <div className={styles.pluginSettings}>
                      <p className={styles.sectionLabel} style={{ marginBottom: 8 }}>Parámetros del módulo</p>
                      <React.Suspense fallback={<div className={dv.mutedCell}>Cargando configuración...</div>}>
                        <SettingsComp
                          settings={formData}
                          updateSettings={(newSettings) => {
                            setFormData(newSettings);
                            updateSettings(newSettings);
                          }}
                        />
                      </React.Suspense>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>

          {plugins.length === 0 && (
            <div className={dv.empty}>
              <Puzzle size={32} style={{ margin: '0 auto 8px', opacity: 0.4 }} />
              <p>No hay plugins detectados en el sistema.</p>
            </div>
          )}
        </div>
      )}

      <div className={styles.saveBar}>
        <Button onClick={() => handleSubmit()} size="lg">
          Guardar todo
        </Button>
      </div>

      {isMapOpen && (
        <MapPickerModal
          title="Configurar Ubicación Central"
          initialLat={formData.lat}
          initialLng={formData.lng}
          initialAddress={formData.direccion || ''}
          onConfirm={(lat, lng, address) => {
            setFormData({ ...formData, lat, lng, direccion: address });
            setIsMapOpen(false);
          }}
          onClose={() => setIsMapOpen(false)}
        />
      )}
    </div>
  );
};

export default SettingsView;
