import React, { useState } from 'react';
import { Lock, Wallet } from 'lucide-react';
import { useDataStore } from '../../hooks/useDataStore';
import { Card } from '../../src/shared/ui';
import { formatCurrency } from '../../src/shared/utils/format';
import { EstadoFacturaProveedor } from '../../types';
import ProveedoresList from './ProveedoresList';
import FacturasList from './FacturasList';
import PagosList from './PagosList';
import { OjoMagicoArea } from './OjoMagicoArea';
import { isPluginEnabledById } from '../../src/core/plugins/config';
import dv from '../../src/shared/ui/DataView.module.css';
import styles from './Proveedores.module.css';

type Tab = 'dashboard' | 'proveedores' | 'facturas' | 'pagos';

export const ProveedoresPlugin: React.FC = () => {
    const { facturasProveedor, empresaSettings } = useDataStore();
    const [activeTab, setActiveTab] = useState<Tab>('dashboard');

    if (!isPluginEnabledById(empresaSettings, 'proveedores')) {
        return (
            <Card className={dv.empty}>
                <Lock size={40} style={{ margin: '0 auto var(--space-3)', opacity: 0.45 }} />
                <h2 className={dv.title}>Módulo Desactivado</h2>
                <p className={dv.subtitle}>El módulo de Proveedores se encuentra desactivado.</p>
                <p className={dv.subtitle}>Actívalo desde Configuración del Sistema.</p>
            </Card>
        );
    }

    const renderDashboard = () => {
        const facturasPendientes = facturasProveedor.filter(
            (f) => f.estado === EstadoFacturaProveedor.PENDIENTE || f.estado === EstadoFacturaProveedor.PAGADO_PARCIAL
        );
        const totalDeuda = facturasPendientes.reduce((sum, f) => sum + (f.saldoPagar || 0), 0);

        return (
            <div className={dv.container}>
                <div className={dv.grid3}>
                    <div className={dv.kpiCard}>
                        <p className={dv.kpiLabel}>Total Deuda a Proveedores</p>
                        <p className={`${dv.kpiValue} ${totalDeuda > 0 ? dv.numDanger : ''}`}>
                            {formatCurrency(totalDeuda)}
                        </p>
                        <p className={dv.kpiSub}>
                            {facturasPendientes.length} factura{facturasPendientes.length === 1 ? '' : 's'} pendiente{facturasPendientes.length === 1 ? '' : 's'}
                        </p>
                    </div>
                </div>

                <FacturasList pendingOnly={true} />
            </div>
        );
    };

    const tabs: { id: Tab; label: string }[] = [
        { id: 'dashboard', label: 'Dashboard' },
        { id: 'proveedores', label: 'Proveedores' },
        { id: 'facturas', label: 'Facturas' },
        { id: 'pagos', label: 'Pagos' },
    ];

    return (
        <div className={dv.container}>
            <div className={styles.pluginHeader}>
                <div className={styles.brandRow}>
                    <div className={styles.brandIcon}>
                        <Wallet size={22} />
                    </div>
                    <div>
                        <div className={dv.toolbarGroup}>
                            <h1 className={dv.title}>Proveedores & Compras</h1>
                            <span className={`${dv.badge} ${dv.badgeInfo}`}>v1.0.0</span>
                        </div>
                        <p className={dv.subtitle}>Gestión de facturas y cuentas corrientes</p>
                    </div>
                </div>

                <div className={styles.ojoWrap}>
                    <OjoMagicoArea />
                </div>
            </div>

            <div className={dv.segmented} role="tablist" aria-label="Secciones de proveedores">
                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={activeTab === tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`${dv.segButton} ${activeTab === tab.id ? dv.segButtonActive : ''}`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {activeTab === 'dashboard' && renderDashboard()}
            {activeTab === 'proveedores' && <ProveedoresList />}
            {activeTab === 'facturas' && <FacturasList />}
            {activeTab === 'pagos' && <PagosList />}
        </div>
    );
};

export default ProveedoresPlugin;
