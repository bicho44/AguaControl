import React, { useState, useEffect } from 'react';
import { Database, CheckCircle2, Info } from 'lucide-react';
import { initFirebase } from '../firebase/config';
import { Button, Card } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';

interface SetupViewProps {
  onConfigured: () => void;
}

const SetupView: React.FC<SetupViewProps> = ({ onConfigured }) => {
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const configEncoded = params.get('config');

    if (configEncoded) {
      setIsProcessing(true);
      try {
        const configStr = atob(configEncoded);
        const config = JSON.parse(configStr);

        if (config && config.apiKey && config.projectId) {
          const success = initFirebase(config);
          if (success) {
            localStorage.setItem('firebase_config', JSON.stringify(config));
            window.history.replaceState({}, document.title, window.location.pathname);
            onConfigured();
          } else {
            setError('La configuración del enlace no es válida.');
            setIsProcessing(false);
          }
        } else {
          setError('El enlace de configuración está incompleto.');
          setIsProcessing(false);
        }
      } catch (e) {
        console.error(e);
        setError('Enlace de configuración corrupto.');
        setIsProcessing(false);
      }
    }
  }, [onConfigured]);

  const handleConnect = () => {
    setError('');
    setIsProcessing(true);

    setTimeout(() => {
      try {
        let jsonStr = input.trim();
        jsonStr = jsonStr.replace(/\/\*[\s\S]*?\*\/|([^\\:]|^)\/\/.*$/gm, '');

        const firstBrace = jsonStr.indexOf('{');
        const lastBrace = jsonStr.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace !== -1) {
          jsonStr = jsonStr.substring(firstBrace, lastBrace + 1);
        }

        let config: Record<string, any> | null = null;
        try {
          config = JSON.parse(jsonStr);
        } catch {
          // Safe fallback for unquoted JS object snippets copied from Firebase Console
          const parsed: Record<string, string> = {};
          const pairRegex = /["']?([a-zA-Z][a-zA-Z0-9_]*)["']?\s*:\s*["']([^"']*)["']/g;
          let match: RegExpExecArray | null;
          while ((match = pairRegex.exec(jsonStr)) !== null) {
            parsed[match[1]] = match[2];
          }
          if (Object.keys(parsed).length > 0) {
            config = parsed;
          }
        }

        if (!config || !config.apiKey || !config.projectId) {
          throw new Error(
            "No se pudo interpretar el código o faltan 'apiKey' / 'projectId'. Copiá el bloque firebaseConfig completo."
          );
        }

        const success = initFirebase(config);
        if (success) {
          localStorage.setItem('firebase_config', JSON.stringify(config));
          onConfigured();
        } else {
          setError('No se pudo conectar con Firebase. Verificá que los datos sean correctos.');
        }
      } catch (err: any) {
        console.error(err);
        setError(err.message || 'Error desconocido al procesar la configuración.');
      } finally {
        setIsProcessing(false);
      }
    }, 300);
  };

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
      <Card className={dv.container} >
        <div style={{ width: '100%', maxWidth: '28rem', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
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
            <p className={dv.subtitle}>Conexión inicial de base de datos</p>
          </header>

          <div className={`${dv.banner} ${dv.bannerInfo}`}>
            <Info size={16} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
            <div>
              Pegá el bloque <code>firebaseConfig</code> de tu consola de Firebase:
              <pre className={dv.mono} style={{ margin: '6px 0 0', opacity: 0.85 }}>
                {`{ apiKey: "...", authDomain: "...", projectId: "..." }`}
              </pre>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            <label htmlFor="firebase-config-input" className={dv.kpiLabel} style={{ margin: 0 }}>
              Configuración de Firebase
            </label>
            <textarea
              id="firebase-config-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className={dv.textarea}
              placeholder="Pegá aquí el código completo..."
            />
            {error && (
              <div className={`${dv.banner} ${dv.bannerDanger}`} role="alert" style={{ marginTop: 4 }}>
                {error}
              </div>
            )}
          </div>

          <Button
            onClick={handleConnect}
            disabled={(!input && !isProcessing) || isProcessing}
            fullWidth
            size="lg"
          >
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>{isProcessing ? 'Conectando...' : 'Conectar sistema'}</span>
          </Button>

          <p className={dv.subtitle} style={{ textAlign: 'center' }}>
            Las claves se guardan localmente en este navegador para sincronizar tu stock y remitos.
          </p>
        </div>
      </Card>
    </main>
  );
};

export default SetupView;
