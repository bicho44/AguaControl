import React from 'react';
import { Trash2 } from 'lucide-react';
import Modal from '../../../components/Modal';
import { Button } from './Button';
import dv from './DataView.module.css';

export interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  onConfirm: () => void;
  onClose: () => void;
  isLoading?: boolean;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  variant = 'danger',
  onConfirm,
  onClose,
  isLoading = false,
}) => (
  <Modal isOpen={isOpen} onClose={onClose} title={title}>
    <div className={dv.form}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-3)' }}>
        {variant === 'danger' && (
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 'var(--radius-pill)',
              backgroundColor: 'rgba(220, 38, 38, 0.1)',
              color: 'var(--color-danger)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
            aria-hidden="true"
          >
            <Trash2 size={18} />
          </div>
        )}
        <div className={dv.subtitle} style={{ fontSize: 'var(--text-sm)', lineHeight: 1.5 }}>
          {message}
        </div>
      </div>

      <div className={dv.formFooter}>
        <Button variant="secondary" onClick={onClose} disabled={isLoading}>
          {cancelLabel}
        </Button>
        <Button variant={variant} onClick={onConfirm} disabled={isLoading}>
          {isLoading ? 'Procesando...' : confirmLabel}
        </Button>
      </div>
    </div>
  </Modal>
);
