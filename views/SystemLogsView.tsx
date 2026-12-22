import React, { useState, useMemo } from 'react';
import { Info, Copy } from 'lucide-react';
import { LogEntry, LogLevel } from '../types';
import { Button, Card, Input } from '../src/shared/ui';
import Modal from '../components/Modal';
import { useNotification } from '../context/NotificationContext';
import styles from './SystemLogsView.module.css';

interface SystemLogsViewProps {
  logs: LogEntry[];
}

const getBadgeClass = (level: LogLevel) => {
  if (level === LogLevel.ERROR) return `${styles.badge} ${styles.badgeError}`;
  if (level === LogLevel.WARNING) return `${styles.badge} ${styles.badgeWarning}`;
  return `${styles.badge} ${styles.badgeInfo}`;
};

const SystemLogsView: React.FC<SystemLogsViewProps> = ({ logs }) => {
  const [filter, setFilter] = useState('');
  const [selectedLog, setSelectedLog] = useState<LogEntry | null>(null);
  const { showNotification } = useNotification();

  const filteredLogs = useMemo(() => {
    const term = filter.toLowerCase();
    return logs.filter(
      (log) =>
        log.message.toLowerCase().includes(term) ||
        log.userEmail?.toLowerCase().includes(term) ||
        log.level.toLowerCase().includes(term)
    );
  }, [logs, filter]);

  const handleCopyLog = () => {
    if (!selectedLog) return;
    navigator.clipboard.writeText(JSON.stringify(selectedLog, null, 2));
    showNotification('Log copiado al portapapeles.', 'success');
  };

  return (
    <section className={styles.container} aria-label="Registros de sistema">
      <div className={styles.infoBanner} role="note">
        <Info size={16} className={styles.infoIcon} aria-hidden="true" />
        <span>
          <strong>Soporte técnico:</strong> si ocurre un error, abrí el registro con “Ver detalle” y copiá el JSON para reportarlo.
        </span>
      </div>

      <Card>
        <div className={styles.toolbar}>
          <div className={styles.searchWrap}>
            <Input
              type="search"
              placeholder="Buscar error, usuario o nivel..."
              aria-label="Buscar registros"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Fecha / Hora</th>
                <th>Nivel</th>
                <th>Mensaje</th>
                <th>Usuario</th>
                <th className={styles.right}>Acción</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map((log) => (
                <tr key={log.id}>
                  <td className={styles.mono}>{new Date(log.timestamp).toLocaleString('es-AR')}</td>
                  <td>
                    <span className={getBadgeClass(log.level)}>{log.level}</span>
                  </td>
                  <td className={styles.messageCell} title={log.message}>
                    {log.message}
                  </td>
                  <td className={styles.userCell}>{log.userEmail || 'Sistema'}</td>
                  <td className={styles.right}>
                    <Button variant="ghost" size="sm" onClick={() => setSelectedLog(log)}>
                      Ver detalle
                    </Button>
                  </td>
                </tr>
              ))}
              {filteredLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className={styles.empty}>
                    No se encontraron registros.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {selectedLog && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedLog(null)}
          title="Detalle del Log"
        >
          <div className={styles.detailBody}>
            <div>
              <span className={getBadgeClass(selectedLog.level)}>{selectedLog.level}</span>
            </div>

            <div className={styles.detailMeta}>
              <div>
                <span className={styles.metaLabel}>Fecha</span>
                <span className={styles.mono}>{new Date(selectedLog.timestamp).toLocaleString('es-AR')}</span>
              </div>
              <div>
                <span className={styles.metaLabel}>Usuario</span>
                <span>
                  {selectedLog.userEmail || 'Anónimo'} ({selectedLog.userId || 'N/A'})
                </span>
              </div>
            </div>

            <div>
              <span className={styles.metaLabel}>Mensaje</span>
              <p className={styles.detailMessage}>{selectedLog.message}</p>
            </div>

            <div>
              <span className={styles.metaLabel}>Stack trace / detalles</span>
              <pre className={styles.codeBox}>{selectedLog.details || 'Sin detalles adicionales.'}</pre>
            </div>

            <div className={styles.modalFooter}>
              <Button variant="secondary" onClick={() => setSelectedLog(null)}>
                Cerrar
              </Button>
              <Button variant="primary" onClick={handleCopyLog}>
                <Copy size={14} aria-hidden="true" />
                <span>Copiar JSON</span>
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
};

export default SystemLogsView;
