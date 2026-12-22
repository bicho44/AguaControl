import React, { Component, ErrorInfo, ReactNode } from 'react';
import { Button } from '../src/shared/ui';
import styles from './PluginErrorBoundary.module.css';

interface Props {
  children: ReactNode;
  pluginName: string;
  onCatch: (error: Error, info: ErrorInfo) => void;
}

interface State {
  hasError: boolean;
  error?: Error;
}

class PluginErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.props.onCatch(error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className={styles.box} role="alert">
          <h2 className={styles.title}>Error en Plugin: {this.props.pluginName}</h2>
          <p className={styles.desc}>
            Hubo un problema al cargar este componente. El error ha sido registrado en el sistema.
          </p>
          {this.state.error && (
            <pre className={styles.pre}>
              {this.state.error.message}
              {'\n'}
              {this.state.error.stack}
            </pre>
          )}
          <div>
            <Button variant="danger" size="sm" onClick={() => this.setState({ hasError: false })}>
              Reintentar
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default PluginErrorBoundary;
