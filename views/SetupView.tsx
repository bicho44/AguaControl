import React, { useState, useEffect } from 'react';
import { Database, CheckCircle2, Info, ShieldCheck } from 'lucide-react';
import { initializeApp, deleteApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { initFirebase } from '../firebase/config';
import { Button, Card, Input } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';

interface SetupViewProps {
  onConfigured: () => void;
}

interface FirebaseFormFields {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

const EMPTY_FIELDS: FirebaseFormFields = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};

/** Safe parser for JSON or unquoted Firebase Console object snippets (no eval/new Function). */
function parseFirebaseConfigSnippet(raw: string): Record<string, string> | null {
  let jsonStr = raw.trim();
  jsonStr = jsonStr.replace(/\/\*[\s\S]*?\*\/|([^\\:]|^)\/\/.*$/gm, '');
  const firstBrace = jsonStr.indexOf('{');
  const lastBrace = jsonStr.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1) {
    jsonStr = jsonStr.substring(firstBrace, lastBrace + 1);
  }

  try {
    const parsed = JSON.parse(jsonStr);
    if (parsed && typeof parsed === 'object') return parsed as Record<string, string>;
  } catch {
    const parsed: Record<string, string> = {};
    const pairRegex = /["']?([a-zA-Z][a-zA-Z0-9_]*)["']?\s*:\s*["']([^"']*)["']/g;
    let match: RegExpExecArray | null;
    while ((match = pairRegex.exec(jsonStr)) !== null) {
      parsed[match[1]] = match[2];
    }
    if (Object.keys(parsed).length > 0) return parsed;
  }
  return null;
}

/** Validates credentials by spinning up and tearing down a temporary named Firebase app. */
async function validateFirebaseConfig(config: Record<string, any>): Promise<void> {
  const testAppName = `setup-test-${Date.now()}`;
  const testApp = initializeApp(config, testAppName);
  try {
    getFirestore(testApp);
  } finally {
    await deleteApp(testApp);
  }
}

const SetupView: React.FC<SetupViewProps> = ({ onConfigured }) => {
  const [mode, setMode] = useState<'form' | 'paste'>('form');
  const [fields, setFields] = useState<FirebaseFormFields>(EMPTY_FIELDS);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  const applyAndSaveConfig = async (config: Record<string, any>) => {
    if (!config || !config.apiKey || !config.projectId) {
      throw new Error("Faltan campos obligatorios ('apiKey' y 'projectId').");
    }

    setStatusMessage('Validando configuración de Firebase...');
    await validateFirebaseConfig(config);

    const success = initFirebase(config);
    if (!success) {
      throw new Error('No se pudo inicializar Firebase. Verificá que los datos sean correctos.');
    }

    localStorage.setItem('firebase_config', JSON.stringify(config));
    window.history.replaceState({}, document.title, window.location.pathname);
    onConfigured();
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const configEncoded = params.get('config');

    if (configEncoded) {
      setIsProcessing(true);
      try {
        const config = JSON.parse(atob(configEncoded));
        applyAndSaveConfig(config).catch((err: any) => {
          setError(err?.message || 'El enlace de configuración no es válido.');
          setIsProcessing(false);
          setStatusMessage('');
        });
      } catch {
        setError('Enlace de configuración corrupto.');
        setIsProcessing(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleConnect = async () => {
    setError('');
    setIsProcessing(true);
    try {
      const config =
        mode === 'form'
          ? {
              apiKey: fields.apiKey.trim(),
              authDomain: fields.authDomain.trim() || `${fields.projectId.trim()}.firebaseapp.com`,
              projectId: fields.projectId.trim(),
              storageBucket: fields.storageBucket.trim() || undefined,
              messagingSenderId: fields.messagingSenderId.trim() || undefined,
              appId: fields.appId.trim() || undefined,
            }
          : parseFirebaseConfigSnippet(input);

      if (!config) {
        throw new Error(
          "No se pudo interpretar el código. Copiá el bloque firebaseConfig completo (desde '{' hasta '}')."
        );
      }

      await applyAndSaveConfig(config);
    } catch (err: any) {
      console.error(err);
      setError(err?.message || 'Error desconocido al procesar la configuración.');
      setStatusMessage('');
    } finally {
      setIsProcessing(false);
    }
  };

  const canSubmit =
    !isProcessing && (mode === 'form' ? Boolean(fields.apiKey.trim() && fields.projectId.trim()) : Boolean(input.trim()));

  return (
    <main
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'var(--space-4)',
        backgroundColor: 'var(--color-bg)',
      }}
    >
      <Card className={dv.container}>
        <div style={{ width: '100%', maxWidth: '30rem', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <header style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--space-2)' }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 'var(--radius-lg)',
                backgroundColor: 'var(--color-brand-600)',
                color: 'var(--color-brand-fg)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              aria-hidden="true"
            >
              <Database size={22} />
            </div>
            <h1 className={dv.title}>AguaControl Setup</h1>
            <p className={dv.subtitle}>Configuración en 5 minutos — una base Firestore dedicada por empresa</p>
          </header>

          <div className={dv.segmented} role="tablist" aria-label="Método de configuración">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'form'}
              className={`${dv.segButton} ${mode === 'form' ? dv.segButtonActive : ''}`}
              onClick={() => setMode('form')}
              style={{ flex: 1 }}
            >
              Formulario guiado
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'paste'}
              className={`${dv.segButton} ${mode === 'paste' ? dv.segButtonActive : ''}`}
              onClick={() => setMode('paste')}
              style={{ flex: 1 }}
            >
              Pegar firebaseConfig
            </button>
          </div>

          {mode === 'form' ? (
            <div className={dv.form} style={{ gap: 'var(--space-3)' }}>
              <Input
                label="Project ID *"
                placeholder="mi-distribuidora-prod"
                value={fields.projectId}
                onChange={(e) => setFields({ ...fields, projectId: e.target.value })}
              />
              <Input
                label="API Key *"
                placeholder="AIzaSy..."
                value={fields.apiKey}
                onChange={(e) => setFields({ ...fields, apiKey: e.target.value })}
              />
              <div className={dv.grid2}>
                <Input
                  label="Auth Domain"
                  placeholder="proyecto.firebaseapp.com"
                  value={fields.authDomain}
                  onChange={(e) => setFields({ ...fields, authDomain: e.target.value })}
                />
                <Input
                  label="Storage Bucket"
                  placeholder="proyecto.appspot.com"
                  value={fields.storageBucket}
                  onChange={(e) => setFields({ ...fields, storageBucket: e.target.value })}
                />
              </div>
              <div className={dv.grid2}>
                <Input
                  label="Messaging Sender ID"
                  placeholder="1234567890"
                  value={fields.messagingSenderId}
                  onChange={(e) => setFields({ ...fields, messagingSenderId: e.target.value })}
                />
                <Input
                  label="App ID"
                  placeholder="1:1234:web:abcd"
                  value={fields.appId}
                  onChange={(e) => setFields({ ...fields, appId: e.target.value })}
                />
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              <div className={`${dv.banner} ${dv.bannerInfo}`}>
                <Info size={16} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
                <div>
                  Pegá el objeto <code>firebaseConfig</code> de tu consola de Firebase (parseo seguro, sin ejecución de código).
                </div>
              </div>
              <label htmlFor="firebase-config-input" className={dv.kpiLabel} style={{ margin: 0 }}>
                Configuración de Firebase
              </label>
              <textarea
                id="firebase-config-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                className={dv.textarea}
                placeholder={`{\n  "apiKey": "...",\n  "authDomain": "...",\n  "projectId": "..."\n}`}
              />
            </div>
          )}

          {error && (
            <div className={`${dv.banner} ${dv.bannerDanger}`} role="alert">
              {error}
            </div>
          )}

          {statusMessage && !error && (
            <div className={`${dv.banner} ${dv.bannerInfo}`} role="status">
              {statusMessage}
            </div>
          )}

          <Button onClick={handleConnect} disabled={!canSubmit} fullWidth size="lg">
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>{isProcessing ? 'Conectando...' : 'Validar y conectar sistema'}</span>
          </Button>

          <div className={`${dv.banner}`} style={{ alignItems: 'flex-start' }}>
            <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 2, color: 'var(--color-brand-600)' }} aria-hidden="true" />
            <div style={{ fontSize: 'var(--text-xs)' }}>
              <strong>Checklist rápido en Firebase Console:</strong>
              <ol style={{ margin: '4px 0 0', paddingLeft: '1.1rem' }}>
                <li>Habilitá Authentication (Email/Password).</li>
                <li>Creá una base Cloud Firestore.</li>
                <li>Aplicá el archivo <code>firestore.rules</code> del repositorio.</li>
              </ol>
            </div>
          </div>
        </div>
      </Card>
    </main>
  );
};

export default SetupView;
