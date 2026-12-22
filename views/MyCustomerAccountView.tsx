import React from 'react';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useDataStore } from '../hooks/useDataStore';
import { AccountStatement } from '../components/AccountStatement';
import styles from './MyCustomerAccountView.module.css';

const MyCustomerAccountView: React.FC = () => {
    const { user } = useAuth();
    const { clientes, facturas, remitos, productos, registrosPago } = useDataStore();

    const clienteId = user?.clienteId;
    const cliente = clientes.find(c => c.id === clienteId);

    if (!clienteId || !cliente) {
        return (
            <section className={styles.emptyState}>
                <AlertTriangle size={32} className={styles.emptyIcon} aria-hidden="true" />
                <h2 className={styles.emptyTitle}>Cuenta no vinculada</h2>
                <p className={styles.emptyText}>
                    Su usuario no está vinculado a ninguna cuenta de cliente. Por favor, contacte con administración.
                </p>
            </section>
        );
    }

    return (
        <section className={styles.container}>
            <AccountStatement
                cliente={cliente}
                facturas={facturas}
                remitos={remitos}
                productos={productos}
                registrosPago={registrosPago}
            />

            <footer className={styles.infoBox}>
                <span className={styles.infoIcon} aria-hidden="true">
                    <AlertCircle size={16} />
                </span>
                <div>
                    <h4 className={styles.infoTitle}>¿Dudas con tu saldo?</h4>
                    <p className={styles.infoText}>
                        El saldo mostrado contempla todas las facturas impagas y los remitos pendientes de facturación. Si realizaste un pago y no figura en la lista, por favor contactanos enviando el comprobante.
                    </p>
                </div>
            </footer>
        </section>
    );
};

export default MyCustomerAccountView;
