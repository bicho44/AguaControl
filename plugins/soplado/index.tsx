import React from 'react';
import { FlaskConical } from 'lucide-react';
import { AppPlugin } from '../types';
import { Rol } from '../../types';

const sopladoPlugin: AppPlugin = {
  id: 'soplado',
  name: 'Soplado de Bidones',
  label: 'Soplado',
  description: 'Gestión avanzada para el soplado de bidones, moldes, preformas y control de merma diaria.',
  icon: <FlaskConical size={18} strokeWidth={1.75} />,
  roles: [Rol.ADMINISTRADOR, Rol.SOPLADOR],
  defaultEnabled: false,
  loadComponent: () => import('./SopladoPlugin'),
  loadDashboardWidget: () => import('./SopladoDashboardWidget'),
  loadSettingsComponent: () => import('./SopladoSettings'),
};

export default sopladoPlugin;
