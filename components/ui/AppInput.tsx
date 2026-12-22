import React from 'react';
import { Input } from '../../src/shared/ui/Input';

interface AppInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

const AppInput: React.FC<AppInputProps> = (props) => {
  return <Input {...props} />;
};

export default AppInput;
