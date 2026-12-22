import React from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Wallet,
  FileText,
  ClipboardCheck,
  Map as MapIcon,
  Users,
  BookOpen,
  Receipt,
  Handshake,
  ClipboardList,
  Package,
  Truck,
  Upload,
  Settings,
  Terminal,
  UserCircle,
  X,
} from 'lucide-react';
import { getPathFromView } from '../src/core/router/routes';
import { View, Usuario, Rol, EmpresaSettings, TipoVendedor } from '../types';
import plugins, { isPluginEnabled } from '../plugins';
import styles from './Sidebar.module.css';

interface SidebarProps {
  currentView: View;
  setCurrentView: (view: View) => void;
  isSidebarOpen: boolean;
  onClose: () => void;
  currentUser: Usuario;
  empresaSettings: EmpresaSettings;
  appVersion: string;
}

interface NavItem {
  view: View;
  label: string;
  icon: React.ReactElement;
  roles: Rol[];
  excludeExternal?: boolean;
}

const mainNavItems: NavItem[] = [
  { view: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={16} aria-hidden="true" />, roles: [Rol.ADMINISTRADOR, Rol.REPARTIDOR, Rol.SOPLADOR] },
  { view: 'caja', label: 'Caja', icon: <Wallet size={16} aria-hidden="true" />, roles: [Rol.ADMINISTRADOR] },
  { view: 'remitos', label: 'Remitos', icon: <FileText size={16} aria-hidden="true" />, roles: [Rol.ADMINISTRADOR, Rol.REPARTIDOR], excludeExternal: true },
  { view: 'planillas', label: 'Stock y Cargas', icon: <ClipboardCheck size={16} aria-hidden="true" />, roles: [Rol.ADMINISTRADOR] },
  { view: 'rutas', label: 'Hoja de Ruta', icon: <MapIcon size={16} aria-hidden="true" />, roles: [Rol.ADMINISTRADOR] },
];

const managementNavItems: NavItem[] = [
  { view: 'clientes', label: 'Clientes', icon: <Users size={16} aria-hidden="true" />, roles: [Rol.ADMINISTRADOR, Rol.REPARTIDOR], excludeExternal: true },
  { view: 'cuentacorriente', label: 'Cta. Corriente', icon: <BookOpen size={16} aria-hidden="true" />, roles: [Rol.ADMINISTRADOR] },
  { view: 'facturas', label: 'Facturas', icon: <Receipt size={16} aria-hidden="true" />, roles: [Rol.ADMINISTRADOR] },
  { view: 'contratos', label: 'Contratos', icon: <Handshake size={16} aria-hidden="true" />, roles: [Rol.ADMINISTRADOR] },
];

const catalogNavItems: NavItem[] = [
  { view: 'servicios', label: 'Servicios', icon: <ClipboardList size={16} aria-hidden="true" />, roles: [Rol.ADMINISTRADOR] },
  { view: 'productos', label: 'Productos', icon: <Package size={16} aria-hidden="true" />, roles: [Rol.ADMINISTRADOR] },
];

const systemNavItems: NavItem[] = [
  { view: 'usuarios', label: 'Usuarios', icon: <Truck size={16} aria-hidden="true" />, roles: [Rol.ADMINISTRADOR] },
  { view: 'importar', label: 'Imp./Exp. Datos', icon: <Upload size={16} aria-hidden="true" />, roles: [Rol.ADMINISTRADOR] },
  { view: 'settings', label: 'Configuración', icon: <Settings size={16} aria-hidden="true" />, roles: [Rol.ADMINISTRADOR] },
  { view: 'logs', label: 'Logs de Sistema', icon: <Terminal size={16} aria-hidden="true" />, roles: [Rol.ADMINISTRADOR] },
];

const userNavItems: NavItem[] = [
  { view: 'my_account', label: 'Mi Cuenta', icon: <BookOpen size={16} aria-hidden="true" />, roles: [Rol.CLIENTE] },
  { view: 'my_profile', label: 'Mi Perfil', icon: <UserCircle size={16} aria-hidden="true" />, roles: [Rol.ADMINISTRADOR, Rol.REPARTIDOR, Rol.SOPLADOR, Rol.CLIENTE] },
];

const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  isSidebarOpen,
  onClose,
  currentUser,
  empresaSettings,
  appVersion,
}) => {
  const filterItems = (items: NavItem[]) =>
    items.filter(item => {
      if (!item.roles.includes(currentUser.rol)) return false;
      if (item.excludeExternal && currentUser.tipo === TipoVendedor.EXTERNO) return false;
      return true;
    });

  const group1 = filterItems(mainNavItems);
  const group2 = filterItems(managementNavItems);
  const group3 = filterItems(catalogNavItems);
  const group4 = filterItems(systemNavItems);
  const group5 = filterItems(userNavItems);

  const pluginItems = plugins.filter(p => {
    if (!p.roles.includes(currentUser.rol)) return false;
    return isPluginEnabled(p, empresaSettings);
  });

  const brandName = empresaSettings.nombreFantasia || empresaSettings.nombre || 'AguaControl';

  const renderSection = (title: string, items: NavItem[]) => {
    if (items.length === 0) return null;
    return (
      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>{title}</h3>
        <ul className={styles.navList}>
          {items.map(item => {
            const isActive = currentView === item.view;
            return (
              <li key={item.view}>
                <Link
                  to={getPathFromView(item.view)}
                  onClick={onClose}
                  aria-current={isActive ? 'page' : undefined}
                  className={`${styles.navLink} ${isActive ? styles.navLinkActive : ''}`.trim()}
                >
                  <span className={styles.navIcon}>{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    );
  };

  return (
    <aside
      aria-label="Menú lateral"
      className={`${styles.sidebar} ${isSidebarOpen ? styles.sidebarOpen : ''}`.trim()}
    >
      <div className={styles.inner}>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar menú"
          className={styles.closeButton}
        >
          <X size={18} aria-hidden="true" />
        </button>

        <div className={styles.brand}>
          {empresaSettings.logo ? (
            <img src={empresaSettings.logo} alt={brandName} className={styles.brandLogo} />
          ) : (
            <>
              <span className={styles.brandMark} aria-hidden="true">
                {brandName.charAt(0).toUpperCase()}
              </span>
              <span className={styles.brandName}>{brandName}</span>
            </>
          )}
        </div>

        <Link
          to={getPathFromView('my_profile')}
          onClick={onClose}
          className={`${styles.profileLink} ${currentView === 'my_profile' ? styles.profileLinkActive : ''}`.trim()}
        >
          <div className={styles.avatar}>
            {currentUser.avatarUrl ? (
              <img src={currentUser.avatarUrl} alt={currentUser.nombre} className={styles.avatarImg} />
            ) : (
              currentUser.nombre.charAt(0).toUpperCase()
            )}
          </div>
          <div className={styles.profileMeta}>
            <p className={styles.profileName}>{currentUser.nombre}</p>
            <p className={styles.profileRole}>{currentUser.rol}</p>
          </div>
        </Link>

        <nav className={styles.navScroll} aria-label="Navegación principal">
          {renderSection('Operación', group1)}
          {group2.length > 0 && (
            <>
              <hr className={styles.divider} />
              {renderSection('Gestión', group2)}
            </>
          )}

          {pluginItems.length > 0 && (
            <>
              <hr className={styles.divider} />
              <section className={styles.section}>
                <h3 className={styles.sectionTitle}>Módulos</h3>
                <ul className={styles.navList}>
                  {pluginItems.map(plugin => {
                    const pluginView = `plugin_${plugin.id}` as View;
                    const isActive = currentView === pluginView;
                    return (
                      <li key={plugin.id}>
                        <Link
                          to={getPathFromView(pluginView)}
                          onClick={onClose}
                          aria-current={isActive ? 'page' : undefined}
                          className={`${styles.navLink} ${isActive ? styles.navLinkActive : ''}`.trim()}
                        >
                          <span className={styles.navIcon}>{plugin.icon}</span>
                          <span>{plugin.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </>
          )}

          {group3.length > 0 && (
            <>
              <hr className={styles.divider} />
              {renderSection('Catálogos', group3)}
            </>
          )}

          {group4.length > 0 && (
            <>
              <hr className={styles.divider} />
              {renderSection('Sistema', group4)}
            </>
          )}

          {group5.length > 0 && (
            <>
              <hr className={styles.divider} />
              {renderSection('Cuenta', group5)}
            </>
          )}
        </nav>

        <footer className={styles.footer}>
          <p className={styles.version}>v{appVersion}</p>
        </footer>
      </div>
    </aside>
  );
};

export default Sidebar;
