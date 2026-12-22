import React from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  FileText,
  Users,
  Wallet,
  Menu,
  UserCircle,
  BookOpen,
  Factory,
} from 'lucide-react';
import { Rol, TipoVendedor, Usuario, View } from '../../../types';
import { getPathFromView } from '../../core/router/routes';
import styles from './BottomNav.module.css';

interface BottomNavItem {
  view: View;
  label: string;
  icon: React.ReactNode;
}

export interface BottomNavProps {
  currentView: View;
  currentUser: Usuario;
  onOpenMenu: () => void;
}

const getItemsForUser = (user: Usuario): BottomNavItem[] => {
  const isExternal = user.tipo === TipoVendedor.EXTERNO;

  if (user.rol === Rol.CLIENTE) {
    return [
      { view: 'dashboard', label: 'Inicio', icon: <LayoutDashboard size={20} aria-hidden="true" /> },
      { view: 'my_account', label: 'Mi Cuenta', icon: <BookOpen size={20} aria-hidden="true" /> },
      { view: 'my_profile', label: 'Perfil', icon: <UserCircle size={20} aria-hidden="true" /> },
    ];
  }

  if (user.rol === Rol.SOPLADOR) {
    return [
      { view: 'dashboard', label: 'Inicio', icon: <LayoutDashboard size={20} aria-hidden="true" /> },
      { view: 'plugin_soplado', label: 'Soplado', icon: <Factory size={20} aria-hidden="true" /> },
      { view: 'my_profile', label: 'Perfil', icon: <UserCircle size={20} aria-hidden="true" /> },
    ];
  }

  if (user.rol === Rol.REPARTIDOR) {
    if (isExternal) {
      return [
        { view: 'dashboard', label: 'Inicio', icon: <LayoutDashboard size={20} aria-hidden="true" /> },
        { view: 'my_profile', label: 'Perfil', icon: <UserCircle size={20} aria-hidden="true" /> },
      ];
    }
    return [
      { view: 'dashboard', label: 'Inicio', icon: <LayoutDashboard size={20} aria-hidden="true" /> },
      { view: 'remitos', label: 'Remitos', icon: <FileText size={20} aria-hidden="true" /> },
      { view: 'clientes', label: 'Clientes', icon: <Users size={20} aria-hidden="true" /> },
      { view: 'my_profile', label: 'Perfil', icon: <UserCircle size={20} aria-hidden="true" /> },
    ];
  }

  // Administrador
  return [
    { view: 'dashboard', label: 'Inicio', icon: <LayoutDashboard size={20} aria-hidden="true" /> },
    { view: 'remitos', label: 'Remitos', icon: <FileText size={20} aria-hidden="true" /> },
    { view: 'clientes', label: 'Clientes', icon: <Users size={20} aria-hidden="true" /> },
    { view: 'caja', label: 'Caja', icon: <Wallet size={20} aria-hidden="true" /> },
  ];
};

export const BottomNav: React.FC<BottomNavProps> = ({ currentView, currentUser, onOpenMenu }) => {
  const items = getItemsForUser(currentUser);

  return (
    <nav className={styles.bottomNav} aria-label="Navegación principal móvil">
      {items.map(item => {
        const isActive = currentView === item.view;
        return (
          <Link
            key={item.view}
            to={getPathFromView(item.view)}
            className={`${styles.item} ${isActive ? styles.active : ''}`.trim()}
            aria-current={isActive ? 'page' : undefined}
          >
            {item.icon}
            <span className={styles.label}>{item.label}</span>
          </Link>
        );
      })}
      <button
        type="button"
        onClick={onOpenMenu}
        className={styles.item}
        aria-label="Abrir menú completo"
      >
        <Menu size={20} aria-hidden="true" />
        <span className={styles.label}>Más</span>
      </button>
    </nav>
  );
};
