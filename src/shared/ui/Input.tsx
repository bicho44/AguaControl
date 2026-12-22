import React, { useId } from 'react';
import styles from './Field.module.css';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
}

export const Input: React.FC<InputProps> = ({
  label,
  helperText,
  error,
  id,
  className = '',
  ...rest
}) => {
  const generatedId = useId();
  const inputId = id || generatedId;
  const feedbackId = error || helperText ? `${inputId}-feedback` : undefined;

  return (
    <div className={styles.field}>
      {label && (
        <label htmlFor={inputId} className={styles.label}>
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`${styles.control} ${error ? styles.invalid : ''} ${className}`.trim()}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={feedbackId}
        {...rest}
      />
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
