import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import styles from './Notification.module.css';

type NotificationType = 'success' | 'error';

interface NotificationProps {
  message: string;
  type: NotificationType;
  onClose: () => void;
}

const Notification: React.FC<NotificationProps> = ({ message, type, onClose }) => {
  useEffect(() => {
    const timerId = setTimeout(onClose, 4000);
    return () => clearTimeout(timerId);
  }, [onClose]);

  const isSuccess = type === 'success';

  return (
    <div role="alert" className={styles.toast}>
      <span
        className={`${styles.icon} ${isSuccess ? styles.successIcon : styles.errorIcon}`}
        aria-hidden="true"
      >
        {isSuccess ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
      </span>
      <div className={styles.message}>{message}</div>
      <button
        type="button"
        onClick={onClose}
        className={styles.closeButton}
        aria-label="Cerrar notificación"
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
};

export default Notification;
