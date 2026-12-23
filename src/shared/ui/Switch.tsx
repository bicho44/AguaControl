import React from 'react';
import styles from './Switch.module.css';

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  id?: string;
}

export const Switch: React.FC<SwitchProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  id,
}) => (
  <label className={styles.wrap} htmlFor={id}>
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`${styles.track} ${checked ? styles.trackActive : ''}`}
    >
      <span className={styles.knob} />
    </button>
    {(label || description) && (
      <div>
        {label && <div className={styles.label}>{label}</div>}
        {description && <div className={styles.description}>{description}</div>}
      </div>
    )}
  </label>
);
