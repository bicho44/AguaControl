import React, { useState, useEffect, Suspense, lazy, useCallback } from 'react';
import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom';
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

const ViewLoadingFallback: React.FC = () => (
  <div className="flex items-center justify-center py-16">
    <div className="text-sm font-medium text-gray-500 dark:text-gray-400">Cargando vista...</div>
  </div>
);

const NotificationContainer: React.FC = () => {
  const { notifications, removeNotification } = useNotification();

  return (
    <div className="fixed top-4 right-4 z-[100] space-y-2">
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
      return <div className="flex h-screen items-center justify-center dark:bg-gray-900"><div className="text-primary-600 dark:text-white">Cargando...</div></div>;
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
             <div className="p-8">
               <div className="bg-yellow-50 border-l-4 border-yellow-400 p-6 rounded-2xl flex flex-col gap-2">
                 <h3 className="text-yellow-800 font-bold uppercase">Módulo Desactivado</h3>
                 <p className="text-yellow-700 text-sm">Este módulo no está habilitado en la configuración de la empresa.</p>
               </div>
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

  return (
    <div className="flex bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-gray-100 h-screen w-full overflow-hidden">
      <a href="#main-content" className="skip-link">
        Saltar al contenido principal
      </a>

      {/* Backdrop para cerrar el menú en móviles */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 md:hidden backdrop-blur-sm transition-opacity"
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

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto">
        <header className="p-4 sm:p-6 lg:p-8 pb-0 flex justify-between items-center">
            <button 
                type="button"
                onClick={() => setSidebarOpen(!isSidebarOpen)} 
                aria-label={isSidebarOpen ? 'Cerrar menú' : 'Abrir menú'}
                aria-expanded={isSidebarOpen}
                className="md:hidden p-2 bg-white dark:bg-gray-800 shadow-sm rounded-md border dark:border-gray-700 min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
                <svg className="h-6 w-6 text-primary-600 dark:text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16m-7 6h7" />
                </svg>
            </button>
            <button 
                type="button"
                onClick={logout} 
                className="ml-auto px-4 py-2 min-h-[44px] bg-red-600 text-white rounded-md text-sm hover:bg-red-700"
            >
                Cerrar Sesión
            </button>
        </header>
        <main id="main-content" className="flex-1 p-4 sm:p-6 lg:p-8 mobile-safe-main">
          <Suspense fallback={<ViewLoadingFallback />}>
            {renderView()}
          </Suspense>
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
