import React, { useState, useEffect, Suspense, lazy, useCallback } from 'react';
import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom';
import { Menu, LogOut } from 'lucide-react';
import Sidebar from './components/Sidebar';
import LoginView from './views/LoginView';
import SetupView from './views/SetupView';
import plugins, { getPluginComponent, isPluginEnabled } from './plugins';
import { DataStoreProvider, useDataStore } from './hooks/useDataStore';
import { View, Rol, LogLevel } from './types';
import PluginErrorBoundary from './components/PluginErrorBoundary';
import { NotificationProvider, useNotification } from './context/NotificationContext';
import Notification from './components/Notification';
import { AuthProvider, useAuth } from './context/AuthContext';
import { app as firebaseApp } from './firebase/config';
import { getPathFromView, getViewFromPath } from './src/core/router/routes';
import { BottomNav } from './src/shared/ui/BottomNav';
import styles from './App.module.css';

const DashboardView = lazy(() => import('./views/DashboardView'));
const RemitosView = lazy(() => import('./views/RemitosView'));
const ClientesView = lazy(() => import('./views/ClientesView'));
const UsuariosView = lazy(() => import('./views/UsuariosView'));
const ProductosView = lazy(() => import('./views/ProductosView'));
const ServiciosView = lazy(() => import('./views/ServiciosView'));
const FacturacionView = lazy(() => import('./views/FacturacionView'));
const FacturasListView = lazy(() => import('./views/FacturasListView'));
const ImportarView = lazy(() => import('./views/ImportarView'));
const CajaView = lazy(() => import('./views/CajaView'));
const SettingsView = lazy(() => import('./views/SettingsView'));
const ContratosView = lazy(() => import('./views/ContratosView'));
const RutasView = lazy(() => import('./views/RutasView'));
const GestionStockView = lazy(() => import('./views/GestionStockView'));
const SystemLogsView = lazy(() => import('./views/SystemLogsView'));
const MyProfileView = lazy(() => import('./views/MyProfileView'));
const MyCustomerAccountView = lazy(() => import('./views/MyCustomerAccountView'));

// --- Configuración de la Versión ---
const APP_VERSION = '2.9.0 (Integración Soplado)';

const VIEW_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  caja: 'Caja',
  remitos: 'Remitos',
  clientes: 'Clientes',
  cuentacorriente: 'Cuenta Corriente',
  facturas: 'Facturas',
  contratos: 'Contratos',
  planillas: 'Stock y Cargas',
  stock_planta: 'Stock de Planta',
  rutas: 'Hoja de Ruta',
  productos: 'Productos',
  servicios: 'Servicios',
  usuarios: 'Usuarios',
  importar: 'Importar / Exportar',
  settings: 'Configuración',
  logs: 'Logs del Sistema',
  my_profile: 'Mi Perfil',
  my_account: 'Mi Cuenta',
};

const ViewLoadingFallback: React.FC = () => (
  <div className={styles.loading}>Cargando vista...</div>
);

const DataLoadingSkeleton: React.FC = () => (
  <div className={styles.skeletonContainer} role="status" aria-live="polite" aria-label="Cargando datos">
    <div className={styles.skeletonStatus}>Sincronizando datos con la base...</div>
    <div className={styles.skeletonGrid}>
      <div className={styles.skeletonCard} />
      <div className={styles.skeletonCard} />
      <div className={styles.skeletonCard} />
    </div>
    <div className={styles.skeletonRows}>
      <div className={styles.skeletonRow} />
      <div className={styles.skeletonRow} />
      <div className={styles.skeletonRow} />
      <div className={styles.skeletonRow} />
    </div>
  </div>
);

const NotificationContainer: React.FC = () => {
  const { notifications, removeNotification } = useNotification();

  return (
    <div className={styles.toastStack}>
      {notifications.map(notification => (
        <Notification
          key={notification.id}
          message={notification.message}
          type={notification.type}
          onClose={() => removeNotification(notification.id)}
        />
      ))}
    </div>
  );
};

function AppContent() {
  const { user, loading: authLoading, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const currentView = getViewFromPath(location.pathname);
  const setCurrentView = useCallback((view: View) => {
    navigate(getPathFromView(view));
  }, [navigate]);
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const dataStore = useDataStore();
  const { addLog } = dataStore;
  
  // --- Global Error Capture ---
  useEffect(() => {
    const handleGlobalError = (event: ErrorEvent) => {
      addLog({
        level: LogLevel.ERROR,
        message: event.message,
        details: event.error?.stack || 'No stack trace',
        userEmail: user?.email,
        userId: user?.id,
        route: currentView
      });
    };

    const handlePromiseRejection = (event: PromiseRejectionEvent) => {
      addLog({
        level: LogLevel.ERROR,
        message: 'Unhandled Promise Rejection',
        details: JSON.stringify(event.reason),
        userEmail: user?.email,
        userId: user?.id,
        route: currentView
      });
    };

    window.addEventListener('error', handleGlobalError);
    window.addEventListener('unhandledrejection', handlePromiseRejection);

    return () => {
      window.removeEventListener('error', handleGlobalError);
      window.removeEventListener('unhandledrejection', handlePromiseRejection);
    };
  }, [user?.email, user?.id, currentView, addLog]);
  // ----------------------------

  useEffect(() => {
    // Normalize root path "/" to "/dashboard" while preserving deep links like "/remitos"
    if (user && location.pathname === '/') {
      navigate('/dashboard', { replace: true });
    }
  }, [user, location.pathname, navigate]);

  if (authLoading) {
      return <div className={styles.fullScreenLoading}>Cargando...</div>;
  }

  if (!user) {
      return <LoginView />;
  }

  const renderView = () => {
    // Seguridad: Permitir 'dashboard' también a los repartidores y sopladores
    const allowedViewsForRepartidor: View[] = ['dashboard', 'remitos', 'clientes', 'my_profile'];
    const allowedViewsForSoplador: View[] = ['dashboard', 'my_profile'];
    const allowedViewsForCliente: View[] = ['dashboard', 'my_account', 'my_profile'];
    
    // Props comunes para Dashboard (ahora incluye funciones de acción)
    const dashboardProps = {
        remitos: dataStore.remitos,
        productos: dataStore.productos,
        registrosPago: dataStore.registrosPago,
        gastos: dataStore.gastos,
        usuarios: dataStore.usuarios,
        clientes: dataStore.clientes,
        ventasVendedor: dataStore.ventasVendedor,
        empresaSettings: dataStore.empresaSettings,
        causasRecambio: dataStore.causasRecambio,
        planillas: dataStore.planillas,
        movimientosPlanta: dataStore.movimientosStockPlanta,
        facturas: dataStore.facturas,
        // Soplado data
        preformas: dataStore.preformas,
        moldes: dataStore.moldes,
        produccionSoplado: dataStore.produccionSoplado,
        entregasSoplado: dataStore.entregasSoplado,
        // Acciones para botones rápidos
        addRemito: dataStore.addRemito,
        addPagoManual: dataStore.addPagoManual,
        addGasto: dataStore.addGasto,
        addVentaVendedor: dataStore.addVentaVendedor,
        addCliente: dataStore.addCliente,
        addPagoToFactura: dataStore.addPagoToFactura,
        setCurrentView: setCurrentView
    };

    if (user.rol === Rol.REPARTIDOR && !allowedViewsForRepartidor.includes(currentView)) {
      return <DashboardView {...dashboardProps} />;
    }

    if (user.rol === Rol.SOPLADOR && !allowedViewsForSoplador.includes(currentView) && !currentView.startsWith('plugin_')) {
      return <DashboardView {...dashboardProps} />;
    }

    if (user.rol === Rol.CLIENTE && !allowedViewsForCliente.includes(currentView)) {
      return <DashboardView {...dashboardProps} />;
    }

    const renderViewWithFailsafe = (viewName: string, component: React.ReactNode) => {
      return (
        <PluginErrorBoundary 
          pluginName={viewName}
          onCatch={(error, info) => {
            console.error(`ERROR IN VIEW [${viewName}]:`, error, info);
            dataStore.addLog({
              level: LogLevel.ERROR,
              message: `Error en Vista: ${viewName}`,
              details: `${error.message}\n${info.componentStack}`,
              userEmail: user?.email,
              userId: user?.id,
              route: currentView
            });
          }}
        >
          {component}
        </PluginErrorBoundary>
      );
    };

    // --- Soporte para Plugins ---
    if (currentView.startsWith('plugin_')) {
      const pluginId = currentView.replace('plugin_', '');
      const plugin = plugins.find(p => p.id === pluginId);
      if (plugin && plugin.roles.includes(user.rol)) {
        const isEnabled = isPluginEnabled(plugin, dataStore.empresaSettings);
        const PluginComponent = getPluginComponent(plugin);
        if (isEnabled && PluginComponent) {
          return renderViewWithFailsafe(plugin.name, <PluginComponent />);
        } else {
          return (
             <div className={styles.disabledModule}>
               <h3>Módulo Desactivado</h3>
               <p>Este módulo no está habilitado en la configuración de la empresa.</p>
             </div>
          );
        }
      }
    }
    // ----------------------------

    switch (currentView) {
      case 'dashboard':
        return renderViewWithFailsafe('Dashboard', <DashboardView {...dashboardProps} />);
      case 'caja':
        return renderViewWithFailsafe('Caja', 
          <CajaView
            registrosPago={dataStore.registrosPago}
            gastos={dataStore.gastos}
            clientes={dataStore.clientes}
            vendedores={dataStore.usuarios}
            remitos={dataStore.remitos}
            facturas={dataStore.facturas}
            ventasVendedor={dataStore.ventasVendedor}
            productos={dataStore.productos}
            dataStore={dataStore}
            addPagoManual={dataStore.addPagoManual}
            addGasto={dataStore.addGasto}
            addVentaVendedor={dataStore.addVentaVendedor}
            addRemito={dataStore.addRemito}
            addCliente={dataStore.addCliente}
            updateRegistroPago={dataStore.updateRegistroPago}
            updateGasto={dataStore.updateGasto}
            deleteRegistroPago={dataStore.deleteRegistroPago}
            deleteGasto={dataStore.deleteGasto}
            updateRemito={dataStore.updateRemito}
            updateVentaVendedor={dataStore.updateVentaVendedor}
            currentUser={user}
          />
        );
      case 'cuentacorriente':
        return renderViewWithFailsafe('Cuenta Corriente',
          <FacturacionView
            clientes={dataStore.clientes}
            remitos={dataStore.remitos}
            facturas={dataStore.facturas}
            registrosPago={dataStore.registrosPago}
            productos={dataStore.productos}
            contratos={dataStore.contratos}
            servicios={dataStore.servicios}
            addFactura={dataStore.addFactura}
            addPagoToFactura={dataStore.addPagoToFactura}
          />
        );
      case 'facturas':
        return renderViewWithFailsafe('Facturas',
          <FacturasListView
            facturas={dataStore.facturas}
            clientes={dataStore.clientes}
            remitos={dataStore.remitos}
            productos={dataStore.productos}
            registrosPago={dataStore.registrosPago}
            addPagoToFactura={dataStore.addPagoToFactura}
            empresaSettings={dataStore.empresaSettings}
            markFacturaAsSent={dataStore.markFacturaAsSent}
          />
        );
      case 'remitos':
        return renderViewWithFailsafe('Remitos',
          <RemitosView 
            remitos={dataStore.remitos} 
            clientes={dataStore.clientes} 
            vendedores={dataStore.usuarios}
            productos={dataStore.productos}
            registrosPago={dataStore.registrosPago}
            addRemito={dataStore.addRemito}
            updateRemito={dataStore.updateRemito}
            deleteRemito={dataStore.deleteRemito}
            addCliente={dataStore.addCliente}
            currentUser={user}
            causasRecambio={dataStore.causasRecambio}
            empresaSettings={dataStore.empresaSettings}
            facturas={dataStore.facturas}
            addPagoToFactura={dataStore.addPagoToFactura}
          />
        );
      case 'clientes':
        return renderViewWithFailsafe('Clientes',
          <ClientesView 
            clientes={dataStore.clientes}
            remitos={dataStore.remitos}
            productos={dataStore.productos}
            contratos={dataStore.contratos}
            servicios={dataStore.servicios}
            registrosPago={dataStore.registrosPago}
            usuarios={dataStore.usuarios}
            addCliente={dataStore.addCliente}
            updateCliente={dataStore.updateCliente}
            deleteCliente={dataStore.deleteCliente}
            reactivarCliente={dataStore.reactivarCliente}
            deleteContrato={dataStore.deleteContrato}
            addContrato={dataStore.addContrato}
            updateContrato={dataStore.updateContrato}
          />
        );
      case 'usuarios':
        return renderViewWithFailsafe('Usuarios',
          <UsuariosView
            usuarios={dataStore.usuarios}
            registrosPago={dataStore.registrosPago}
            remitos={dataStore.remitos}
            clientes={dataStore.clientes}
            productos={dataStore.productos}
            addUsuario={dataStore.addUsuario}
            updateUsuario={dataStore.updateUsuario}
            ventasVendedor={dataStore.ventasVendedor}
            gastos={dataStore.gastos}
            addVentaVendedor={dataStore.addVentaVendedor}
            addPagoManual={dataStore.addPagoManual}
            addGasto={dataStore.addGasto}
            updateRegistroPago={dataStore.updateRegistroPago}
            updateVentaVendedor={dataStore.updateVentaVendedor}
            deleteRegistroPago={dataStore.deleteRegistroPago}
            deleteVentaVendedor={dataStore.deleteVentaVendedor}
            addRemito={dataStore.addRemito}
            updateRemito={dataStore.updateRemito}
            deleteRemito={dataStore.deleteRemito}
            addPagoToFactura={dataStore.addPagoToFactura}
            causasRecambio={dataStore.causasRecambio}
            facturas={dataStore.facturas}
          />
        );
      case 'productos':
        return renderViewWithFailsafe('Productos',
          <ProductosView
            productos={dataStore.productos}
            addProducto={dataStore.addProducto}
            updateProducto={dataStore.updateProducto}
            deleteProducto={dataStore.deleteProducto}
            reactivarProducto={dataStore.reactivarProducto}
          />
        );
      case 'servicios':
        return renderViewWithFailsafe('Servicios',
          <ServiciosView
            servicios={dataStore.servicios}
            productos={dataStore.productos}
            addServicio={dataStore.addServicio}
            updateServicio={dataStore.updateServicio}
            deleteServicio={dataStore.deleteServicio}
            reactivarServicio={dataStore.reactivarServicio}
          />
        );
      case 'contratos':
        return renderViewWithFailsafe('Contratos',
          <ContratosView
            contratos={dataStore.contratos}
            clientes={dataStore.clientes}
            productos={dataStore.productos}
            servicios={dataStore.servicios}
            addContrato={dataStore.addContrato}
            updateContrato={dataStore.updateContrato}
            deleteContrato={dataStore.deleteContrato}
          />
        );
      case 'planillas': 
      case 'stock_planta':
        return renderViewWithFailsafe('Gestión Stock',
          <GestionStockView
            planillas={dataStore.planillas}
            movimientosPlanta={dataStore.movimientosStockPlanta}
            cierresPlanta={dataStore.cierresPlanta}
            usuarios={dataStore.usuarios}
            productos={dataStore.productos}
            remitos={dataStore.remitos}
            ventasVendedor={dataStore.ventasVendedor}
            addPlanilla={dataStore.addPlanilla}
            updatePlanilla={dataStore.updatePlanilla}
            deletePlanilla={dataStore.deletePlanilla}
            addMovimientoPlanta={dataStore.addMovimientoStockPlanta}
            addCierrePlanta={dataStore.addCierrePlanta}
          />
        );
      case 'rutas':
        return renderViewWithFailsafe('Rutas',
          <RutasView
            clientes={dataStore.clientes}
            usuarios={dataStore.usuarios}
            updateRutasMasivo={dataStore.updateRutasMasivo}
            updateCliente={dataStore.updateCliente}
          />
        );
      case 'importar':
        return renderViewWithFailsafe('Importar',
          <ImportarView 
            clientes={dataStore.clientes} 
            remitos={dataStore.remitos}   
            productos={dataStore.productos}
            addMultipleClientes={dataStore.addMultipleClientes}
            deleteAllClientes={dataStore.deleteAllClientes}
          />
        );
      case 'settings':
          return renderViewWithFailsafe('Configuración',
            <SettingsView
              settings={dataStore.empresaSettings}
              updateSettings={dataStore.updateEmpresaSettings}
              causasRecambio={dataStore.causasRecambio}
              addCausaRecambio={dataStore.addCausaRecambio}
              deleteCausaRecambio={dataStore.deleteCausaRecambio}
            />
          );
      case 'logs':
          return renderViewWithFailsafe('Logs del Sistema', <SystemLogsView logs={dataStore.logs} />);
      case 'my_profile':
          return renderViewWithFailsafe('Mi Perfil', <MyProfileView />);
      case 'my_account':
          return renderViewWithFailsafe('Mi Cuenta', <MyCustomerAccountView />);
      default:
        return renderViewWithFailsafe('Dashboard', <DashboardView {...dashboardProps} />);
    }
  };

  const activePlugin = currentView.startsWith('plugin_')
    ? plugins.find(p => p.id === currentView.replace('plugin_', ''))
    : undefined;
  const pageTitle = activePlugin ? activePlugin.name : (VIEW_LABELS[currentView] || 'Dashboard');

  return (
    <div className={styles.shell}>
      <a href="#main-content" className="skip-link">
        Saltar al contenido principal
      </a>

      {isSidebarOpen && (
        <div
          className={styles.backdrop}
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <Sidebar
        currentView={currentView}
        setCurrentView={setCurrentView}
        isSidebarOpen={isSidebarOpen}
        onClose={() => setSidebarOpen(false)}
        currentUser={user}
        empresaSettings={dataStore.empresaSettings}
        appVersion={APP_VERSION}
      />

      <div className={styles.workspace}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <button
              type="button"
              onClick={() => setSidebarOpen(!isSidebarOpen)}
              aria-label={isSidebarOpen ? 'Cerrar menú' : 'Abrir menú'}
              aria-expanded={isSidebarOpen}
              className={styles.menuButton}
            >
              <Menu size={18} aria-hidden="true" />
            </button>
            <h1 className={styles.topbarTitle}>{pageTitle}</h1>
          </div>

          <button
            type="button"
            onClick={logout}
            className={styles.logoutButton}
          >
            <LogOut size={14} aria-hidden="true" />
            <span>Salir</span>
          </button>
        </header>

        <main id="main-content" className={`${styles.main} mobile-safe-main`}>
          {dataStore.isLoadingData ? (
            <DataLoadingSkeleton />
          ) : (
            <Suspense fallback={<ViewLoadingFallback />}>
              {renderView()}
            </Suspense>
          )}
        </main>
      </div>

      <BottomNav
        currentView={currentView}
        currentUser={user}
        onOpenMenu={() => setSidebarOpen(true)}
      />
    </div>
  );
}

function App() {
  // Comprobamos si Firebase está inicializado
  const [isConfigured, setIsConfigured] = useState(!!firebaseApp);

  const handleConfigured = () => {
      window.location.reload();
  };

  if (!isConfigured) {
      return <SetupView onConfigured={handleConfigured} />;
  }

  return (
    <BrowserRouter>
      <AuthProvider>
        <DataStoreProvider>
          <NotificationProvider>
              <AppContent />
              <NotificationContainer />
          </NotificationProvider>
        </DataStoreProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
