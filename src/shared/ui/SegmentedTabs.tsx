import React from 'react';
import dv from './DataView.module.css';

export interface SegmentedTabItem<T extends string = string> {
  id: T;
  label: string;
}

export interface SegmentedTabsProps<T extends string = string> {
  items: SegmentedTabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  fullWidth?: boolean;
}

export function SegmentedTabs<T extends string = string>({
  items,
  activeId,
  onChange,
  ariaLabel,
  fullWidth = false,
}: SegmentedTabsProps<T>) {
  return (
    <div
      className={dv.segmented}
      role="tablist"
      aria-label={ariaLabel}
      style={fullWidth ? { display: 'flex', width: '100%' } : undefined}
    >
      {items.map(item => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={activeId === item.id}
          onClick={() => onChange(item.id)}
          className={`${dv.segButton} ${activeId === item.id ? dv.segButtonActive : ''}`}
          style={fullWidth ? { flex: 1 } : undefined}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
