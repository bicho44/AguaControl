import React from 'react';
import { NotebookPen } from 'lucide-react';
import { AppPlugin } from '../types';
import { Rol } from '../../types';

const notesPlugin: AppPlugin = {
  id: 'notes',
  name: 'Notas Rápidas',
  label: 'Notas',
  description: 'Herramienta de Notas Rápidas para el administrador y el personal con acceso directo.',
  icon: <NotebookPen size={18} strokeWidth={1.75} />,
  roles: [Rol.ADMINISTRADOR, Rol.REPARTIDOR],
  defaultEnabled: false,
  loadComponent: () => import('./NotesPlugin'),
};

export default notesPlugin;
