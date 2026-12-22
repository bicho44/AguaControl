import React from 'react';
import styles from './Card.module.css';

export interface CardProps {
  title?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export const Card: React.FC<CardProps> = ({ title, action, className = '', children }) => (
  <section className={`${styles.card} ${className}`.trim()}>
    {(title || action) && (
      <header className={styles.header}>
        {title && <h2 className={styles.title}>{title}</h2>}
        {action}
      </header>
    )}
    {children}
  </section>
);
