import React, { useState, useEffect } from 'react';
import { Trash2, RotateCw, Eye, Play } from 'lucide-react';
import Modal from '../../components/Modal';
import { Button } from '../../src/shared/ui';
import { deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { useNotification } from '../../context/NotificationContext';
import dv from '../../src/shared/ui/DataView.module.css';
import styles from './Proveedores.module.css';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    queue: any[];
}

export const OjoMagicoQueueModal: React.FC<Props> = ({ isOpen, onClose, queue }) => {
    const { showNotification } = useNotification();
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [previewType, setPreviewType] = useState<'pdf' | 'image' | null>(null);

    const handleClearQueue = async () => {
        const toDelete = queue.filter((q) => q.status === 'done' || q.status === 'error');
        for (const item of toDelete) {
            try {
                await deleteDoc(doc(db, 'ojo_magico_queue', item.id));
            } catch (e) {
                console.error('Error deleting', e);
            }
        }
        setPreviewUrl(null);
        showNotification(`${toDelete.length} archivos limpiados de la cola.`, 'success');
    };

    const handleDelete = async (itemId: string) => {
        try {
            await deleteDoc(doc(db, 'ojo_magico_queue', itemId));
            setPreviewUrl(null);
        } catch (e) {
            console.error('Error deleting', e);
        }
    };

    const handleRetry = async (item: any) => {
        if (!item.base64) {
            showNotification('La imagen original no está disponible. Debes subirla de nuevo.', 'error');
            return;
        }
        try {
            const currentSession = sessionStorage.getItem('sessionId') || Math.random().toString(36).substring(2, 15);
            sessionStorage.setItem('sessionId', currentSession);
            await updateDoc(doc(db, 'ojo_magico_queue', item.id), {
                status: 'pending',
                error: '',
                uploaderSessionId: currentSession,
            });
            showNotification('Encolado nuevamente para proceso.', 'success');
        } catch {
            // ignored
        }
    };

    const handlePreview = (item: any) => {
        if (!item.base64) {
            showNotification('El archivo originario no está adjunto o se eliminó.', 'error');
            return;
        }

        let type: 'pdf' | 'image' = 'image';
        if (item.mimeType === 'application/pdf') type = 'pdf';
        if (item.fileName?.toLowerCase().endsWith('.pdf')) type = 'pdf';
        setPreviewType(type);

        try {
            const byteCharacters = atob(item.base64);
            const byteNumbers = new Array(byteCharacters.length);
            for (let i = 0; i < byteCharacters.length; i++) {
                byteNumbers[i] = byteCharacters.charCodeAt(i);
            }
            const byteArray = new Uint8Array(byteNumbers);
            const blob = new Blob([byteArray], { type: item.mimeType || 'image/jpeg' });
            const url = URL.createObjectURL(blob);
            setPreviewUrl(url);
        } catch {
            const url = `data:${item.mimeType || 'image/jpeg'};base64,${item.base64}`;
            setPreviewUrl(url);
        }
    };

    useEffect(() => {
        return () => {
            if (previewUrl && previewUrl.startsWith('blob:')) {
                URL.revokeObjectURL(previewUrl);
            }
        };
    }, [previewUrl]);

    const statusBadge = (status: string) => {
        if (status === 'pending') return <span className={`${dv.badge} ${dv.badgeMuted}`}>Pendiente</span>;
        if (status === 'processing') return <span className={`${dv.badge} ${dv.badgeInfo}`}>Procesando...</span>;
        if (status === 'done') return <span className={`${dv.badge} ${dv.badgeSuccess}`}>Completado</span>;
        if (status === 'error') return <span className={`${dv.badge} ${dv.badgeDanger}`}>Error</span>;
        return null;
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Gestión de Cola de Extracción" className={styles.wideModal}>
            <div className={dv.form}>
                <div className={`${dv.banner} ${dv.bannerInfo}`} style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className={dv.primaryCell}>{queue.length} elementos en cola.</span>
                    <Button variant="secondary" size="sm" onClick={handleClearQueue}>
                        Limpiar Completados/Errores
                    </Button>
                </div>

                <div className={styles.queueList}>
                    {queue.length === 0 && (
                        <p className={dv.empty}>No hay archivos en la cola</p>
                    )}
                    {queue.map((item, index) => (
                        <div key={item.id} className={styles.queueItem}>
                            <div className={styles.queueRow}>
                                <span
                                    className={dv.primaryCell}
                                    style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}
                                    title={item.fileName}
                                >
                                    {item.fileName || `Captura #${index + 1}`}
                                </span>
                                <div className={dv.actionGroup}>
                                    {statusBadge(item.status)}

                                    <Button variant="ghost" size="sm" onClick={() => handlePreview(item)} title="Previsualizar">
                                        <Eye size={14} />
                                    </Button>

                                    {(item.status === 'error' || item.status === 'done') && (
                                        <Button variant="ghost" size="sm" onClick={() => handleRetry(item)} title="Re-intentar">
                                            <RotateCw size={14} />
                                        </Button>
                                    )}
                                    {item.status === 'pending' && (
                                        <Button variant="ghost" size="sm" onClick={() => handleRetry(item)} title="Procesar ahora">
                                            <Play size={14} />
                                        </Button>
                                    )}
                                    <Button variant="danger" size="sm" onClick={() => handleDelete(item.id)} title="Eliminar">
                                        <Trash2 size={14} />
                                    </Button>
                                </div>
                            </div>
                            {item.error && (
                                <div className={`${dv.banner} ${dv.bannerDanger}`} title={item.error}>
                                    <div>
                                        <strong>Error de extracción: </strong>
                                        <span>{item.error}</span>
                                    </div>
                                </div>
                            )}
                        </div>
                    ))}
                </div>

                {previewUrl && (
                    <div className={dv.container} style={{ borderTop: '1px solid var(--color-border)', paddingTop: 'var(--space-3)' }}>
                        <div className={dv.headerRow}>
                            <h4 className={dv.primaryCell}>Previsualización</h4>
                            <Button variant="secondary" size="sm" onClick={() => setPreviewUrl(null)}>
                                Cerrar Previsualización
                            </Button>
                        </div>
                        <div className={styles.previewFrame}>
                            {previewType === 'pdf' ? (
                                <iframe src={previewUrl} className={styles.previewIframe} title="PDF Preview" />
                            ) : (
                                <img src={previewUrl} alt="Preview" className={styles.previewImg} />
                            )}
                        </div>
                    </div>
                )}
            </div>
        </Modal>
    );
};
