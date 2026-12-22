import React from 'react';
import { Card as BaseCard } from '../src/shared/ui/Card';

interface CardProps {
  title?: string;
  children: React.ReactNode;
  className?: string;
  compact?: boolean;
}

const Card: React.FC<CardProps> = ({ title, children, className = '', compact = false }) => {
  return (
    <BaseCard title={title} compact={compact} className={className}>
      {children}
    </BaseCard>
  );
};

export default Card;
