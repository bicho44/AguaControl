import React, { useEffect, useRef } from 'react';
import styles from '../../src/shared/ui/Button.module.css';

interface AppButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'success';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  isCancel?: boolean;
  fullWidth?: boolean;
}

const AppButton: React.FC<AppButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading,
  isCancel,
  fullWidth = false,
  className = '',
  type = 'button',
  ...props
}) => {
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isLoading || props.disabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (type === 'submit' && (e.ctrlKey || e.metaKey || e.altKey) && e.key === 'Enter') {
        if (buttonRef.current && buttonRef.current.offsetParent !== null) {
          e.preventDefault();
          buttonRef.current.click();
        }
      }

      const isCancelButton =
        isCancel ||
        ((variant === 'secondary' || variant === 'ghost') &&
          typeof children === 'string' &&
          ['cancelar', 'cancel', 'cerrar', 'close'].includes(children.toLowerCase().trim()));

      if (isCancelButton && e.key === 'Escape') {
        if (buttonRef.current && buttonRef.current.offsetParent !== null) {
          e.preventDefault();
          buttonRef.current.click();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [type, isCancel, isLoading, props.disabled, variant, children]);

  const classes = [
    styles.button,
    styles[variant],
    size !== 'md' ? styles[size] : '',
    fullWidth ? styles.fullWidth : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      ref={buttonRef}
      type={type}
      className={classes}
      disabled={isLoading || props.disabled}
      {...props}
    >
      {isLoading ? 'Cargando...' : children}
    </button>
  );
};

export default AppButton;
