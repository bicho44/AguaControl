import React, { useId } from 'react';
import styles from './Field.module.css';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: SelectOption[];
  helperText?: string;
  error?: string;
  placeholder?: string;
}

export const Select: React.FC<SelectProps> = ({
  label,
  options,
  helperText,
  error,
  placeholder,
  id,
  className = '',
  ...rest
}) => {
  const generatedId = useId();
  const selectId = id || generatedId;
  const feedbackId = error || helperText ? `${selectId}-feedback` : undefined;

  return (
    <div className={styles.field}>
      {label && (
        <label htmlFor={selectId} className={styles.label}>
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={`${styles.control} ${error ? styles.invalid : ''} ${className}`.trim()}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={feedbackId}
        {...rest}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map(opt => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
      {error ? (
        <span id={feedbackId} role="alert" className={styles.error}>
          {error}
        </span>
      ) : (
        helperText && (
          <span id={feedbackId} className={styles.helper}>
            {helperText}
          </span>
        )
      )}
    </div>
  );
};
