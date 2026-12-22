import React from 'react';
import { Select } from '../../src/shared/ui/Select';

interface AppSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: { value: string | number; label: string }[];
}

const AppSelect: React.FC<AppSelectProps> = ({ options, ...props }) => {
  const normalizedOptions = options.map(opt => ({
    value: String(opt.value),
    label: opt.label,
  }));

  return <Select options={normalizedOptions} {...props} />;
};

export default AppSelect;
