import React, { useRef, useState, useEffect } from 'react';
import { UploadCloud, FileText, Camera, X, Check, List, Loader2 } from 'lucide-react';
import { extractFacturaData } from './ocrService';
import { OcrConfig } from './ocrConfig';
import { getPluginConfig } from '../../src/core/plugins/config';
import { useDataStore } from '../../hooks/useDataStore';
import { collection, addDoc, updateDoc, doc, onSnapshot, query, orderBy, limit } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { useNotification } from '../../context/NotificationContext';
import { EstadoFacturaProveedor, Proveedor } from '../../types';
import { getLocalDateString } from '../../utils/dateUtils';
import { Button } from '../../src/shared/ui';
import Modal from '../../components/Modal';
import { formatFacturaNumber } from './FacturasList';
import { OjoMagicoQueueModal } from './OjoMagicoQueueModal';
import dv from '../../src/shared/ui/DataView.module.css';
import styles from './Proveedores.module.css';

interface QueueItem {
    id: string;
    file?: File;
    base64?: string;
    mimeType?: string;
    status: 'pending' | 'processing' | 'done' | 'error';
    error?: string;
}

export const OjoMagicoArea: React.FC = () => {
    const { proveedores, clientes, facturasProveedor, empresaSettings } = useDataStore();
    const { showNotification } = useNotification();

    const [queue, setQueue] = useState<any[]>([]);
    const [isExtracting, setIsExtracting] = useState(false);
    const [isQuotaPaused, setIsQuotaPaused] = useState(false);
    const [showQueueUI, setShowQueueUI] = useState(false);

    useEffect(() => {
        if (!sessionStorage.getItem('sessionId')) {
            sessionStorage.setItem('sessionId', Math.random().toString(36).substring(2, 15));
        }

        const q = query(collection(db, 'ojo_magico_queue'), orderBy('createdAt', 'desc'), limit(30));
        const unsub = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
            data.sort((a: any, b: any) => a.createdAt - b.createdAt);
            setQueue(data);
        });
        return () => unsub();
    }, []);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isDragOver, setIsDragOver] = useState(false);
    const [isCameraModalOpen, setIsCameraModalOpen] = useState(false);
    const [capturedImage, setCapturedImage] = useState<string | null>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [stream, setStream] = useState<MediaStream | null>(null);

    const isProcessingRef = useRef(false);
    const queueRef = useRef(queue);

    useEffect(() => {
        queueRef.current = queue;
    }, [queue]);

    const [queueTrigger, setQueueTrigger] = useState(0);

    useEffect(() => {
        const processNextInQueue = async () => {
            if (isQuotaPaused) return;
            if (isProcessingRef.current) return;

            const nextItem = queue.find((fi) => fi.status === 'pending');

            if (!nextItem) {
                setIsExtracting(false);
                setTimeout(
                    () => window.dispatchEvent(new CustomEvent('ojo_magico_done', { detail: { count: 1 } })),
                    1000
                );
                return;
            }

            isProcessingRef.current = true;
            setIsExtracting(true);

            try {
                await updateDoc(doc(db, 'ojo_magico_queue', nextItem.id), { status: 'processing' });
            } catch (e) {
                console.error('Error setting state to processing', e);
            }

            try {
                const base64String = nextItem.base64;
                const mimeType = nextItem.mimeType;

                if (base64String && mimeType) {
                    await processBase64(base64String, mimeType);
                }

                await new Promise((resolve) => setTimeout(resolve, 3000));
                await updateDoc(doc(db, 'ojo_magico_queue', nextItem.id), { status: 'done', base64: null });
            } catch (error: any) {
                console.error('Error processing factura:', error);
                if (
                    error.message?.includes('429_QUOTA_EXCEEDED') ||
                    error.message?.includes('NETWORK_ERROR')
                ) {
                    await updateDoc(doc(db, 'ojo_magico_queue', nextItem.id), { status: 'pending' });
                    setIsExtracting(false);
                    setIsQuotaPaused(true);
                } else {
                    await updateDoc(doc(db, 'ojo_magico_queue', nextItem.id), {
                        status: 'error',
                        error: error.message,
                    });
                }
            } finally {
                isProcessingRef.current = false;
                setQueueTrigger((t) => t + 1);
            }
        };

        processNextInQueue();
    }, [queue, isQuotaPaused, queueTrigger]);

    useEffect(() => {
        if (isCameraModalOpen && stream && videoRef.current && !capturedImage) {
            videoRef.current.srcObject = stream;
        }
    }, [isCameraModalOpen, stream, capturedImage]);

    const startCamera = async () => {
        try {
            const mediaStream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'environment' },
                audio: false,
            });
            setStream(mediaStream);
            setIsCameraModalOpen(true);
        } catch (err) {
            console.error('Error accessing camera:', err);
            showNotification('No se pudo acceder a la cámara. Verifica los permisos.', 'error');
        }
    };

    const stopCamera = () => {
        if (stream) {
            stream.getTracks().forEach((track) => track.stop());
            setStream(null);
        }
        setIsCameraModalOpen(false);
        setCapturedImage(null);
    };

    const capturePhoto = () => {
        if (videoRef.current && canvasRef.current) {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const dataUrl = canvas.toDataURL('image/jpeg');
                setCapturedImage(dataUrl);
            }
        }
    };

    const handleConfirmPhoto = () => {
        if (!capturedImage) return;

        const base64Data = capturedImage.split(',')[1];
        addToQueue({
            base64: base64Data,
            mimeType: 'image/jpeg',
        });
        showNotification('Foto agregada a la cola de procesamiento...', 'success');
        setCapturedImage(null);
    };

    const processBase64 = async (base64String: string, mimeType: string) => {
        try {
            const { ocr } = getPluginConfig<{ ocr?: OcrConfig }>(empresaSettings, 'proveedores');
            const extractedData = await extractFacturaData(base64String, mimeType, ocr);

            const tipo = (extractedData.tipoComprobante || 'A') as any;
            const pVenta = extractedData.puntoVenta || 0;
            const nComprobante = extractedData.numeroComprobante || 0;

            let foundProvId = '';

            if (extractedData.proveedorCuit || extractedData.proveedorNombre) {
                const sanitizeCuit = (c: string) => (c ? c.replace(/\D/g, '') : '');
                const extCuit = sanitizeCuit(extractedData.proveedorCuit || '');
                const extNombre = (extractedData.proveedorNombre || '').toLowerCase().trim();

                const matchEntity = (list: any[]) => {
                    if (extCuit) {
                        const byCuit = list.find((p) => sanitizeCuit(p.cuit) === extCuit);
                        if (byCuit) return byCuit;
                    }
                    if (extNombre) {
                        const exact = list.find((p) => p.nombre.toLowerCase().trim() === extNombre);
                        if (exact) return exact;
                        if (extNombre.length > 4) {
                            return list.find(
                                (p) =>
                                    p.nombre.toLowerCase().includes(extNombre) ||
                                    extNombre.includes(p.nombre.toLowerCase())
                            );
                        }
                    }
                    return null;
                };

                const prov = matchEntity(proveedores) as Proveedor | null;

                if (prov) {
                    if (pVenta && nComprobante) {
                        const existingFac = facturasProveedor.find(
                            (f) =>
                                f.proveedorId === prov.id &&
                                f.puntoVenta === pVenta &&
                                f.numeroComprobante === nComprobante &&
                                f.tipoComprobante === tipo
                        );

                        if (existingFac) {
                            const errorMsg = `La factura ${tipo} ${formatFacturaNumber({
                                puntoVenta: pVenta,
                                numeroComprobante: nComprobante,
                            })} ya se encuentra registrada para el proveedor ${prov.nombre}.`;
                            showNotification(errorMsg, 'error');
                            throw new Error(errorMsg);
                        }
                    }

                    foundProvId = prov.id;
                    const updates: Partial<Proveedor> = {};
                    if (!prov.email && extractedData.proveedorEmail)
                        updates.email = extractedData.proveedorEmail;
                    if (!prov.telefono && extractedData.proveedorTelefono)
                        updates.telefono = extractedData.proveedorTelefono;
                    if (!prov.direccion && extractedData.proveedorDireccion)
                        updates.direccion = extractedData.proveedorDireccion;
                    if (!prov.ingresosBrutos && extractedData.proveedorIIBB)
                        updates.ingresosBrutos = extractedData.proveedorIIBB;

                    if (Object.keys(updates).length > 0) {
                        await updateDoc(doc(db, 'proveedores', prov.id), updates);
                        showNotification(`Información de proveedor "${prov.nombre}" actualizada`, 'success');
                    }
                } else {
                    const cli = matchEntity(clientes);
                    const baseData = {
                        nombre: extractedData.proveedorNombre || (cli ? cli.nombre : 'Desconocido'),
                        cuit: extractedData.proveedorCuit || '',
                        email: extractedData.proveedorEmail || '',
                        telefono: extractedData.proveedorTelefono || '',
                        direccion: extractedData.proveedorDireccion || '',
                        ingresosBrutos: extractedData.proveedorIIBB || '',
                        activo: true,
                    };

                    if (cli) {
                        baseData.email = baseData.email || cli.email || '';
                        baseData.telefono = baseData.telefono || cli.telefono || '';
                        baseData.direccion = baseData.direccion || cli.direccion || '';
                        baseData.cuit = baseData.cuit || cli.cuit || '';

                        const cliUpdates: any = {};
                        if (!cli.email && extractedData.proveedorEmail)
                            cliUpdates.email = extractedData.proveedorEmail;
                        if (!cli.telefono && extractedData.proveedorTelefono)
                            cliUpdates.telefono = extractedData.proveedorTelefono;
                        if (!cli.direccion && extractedData.proveedorDireccion)
                            cliUpdates.direccion = extractedData.proveedorDireccion;
                        if (!cli.cuit && extractedData.proveedorCuit)
                            cliUpdates.cuit = extractedData.proveedorCuit;

                        if (Object.keys(cliUpdates).length > 0) {
                            await updateDoc(doc(db, 'clientes', cli.id), cliUpdates);
                        }
                    }

                    const newProvRef = await addDoc(collection(db, 'proveedores'), baseData);
                    foundProvId = newProvRef.id;
                    showNotification(`Proveedor "${baseData.nombre}" creado automáticamente`, 'success');
                }
            }

            const dataToSave = {
                proveedorId: foundProvId,
                puntoVenta: extractedData.puntoVenta || 0,
                numeroComprobante: extractedData.numeroComprobante || 0,
                numero: extractedData.numero || '',
                tipoComprobante: tipo,
                fechaEmision: extractedData.fechaEmision || getLocalDateString(new Date()),
                fechaVencimiento: extractedData.fechaVencimiento || getLocalDateString(new Date()),
                subtotalNeto: extractedData.subtotalNeto || 0,
                importeIva: extractedData.importeIva || 0,
                alicuotasIva: extractedData.alicuotasIva || [],
                otrosImpuestos: extractedData.otrosImpuestos || [],
                percepciones: extractedData.percepciones || 0,
                total: extractedData.total || 0,
                saldoPagar: extractedData.total || 0,
                estado: EstadoFacturaProveedor.PENDIENTE,
                observaciones: 'Ingresada por Ojo Mágico',
                observacionesMarkdown: extractedData.observacionesMarkdown || '',
            };

            if (!dataToSave.proveedorId || !dataToSave.total) {
                showNotification(
                    'La factura se procesó pero le faltan datos críticos (total). Revisarla.',
                    'error'
                );
                return;
            }

            await addDoc(collection(db, 'facturas_proveedor'), dataToSave);
            showNotification('Factura registrada exitosamente!', 'success');
        } catch (error: any) {
            if (error.message === '503_OVERLOADED') {
                showNotification('El servicio de IA está saturado. Reintenta en unos minutos.', 'error');
            } else if (error.message === '429_QUOTA_EXCEEDED') {
                showNotification('Sin créditos de IA. El procesamiento se ha pausado.', 'error');
            } else if (error.message === 'NETWORK_ERROR') {
                showNotification(
                    'Error de red. El procesamiento se ha pausado. Revisa tu conexión.',
                    'error'
                );
            } else {
                showNotification('Error extrayendo datos: ' + error.message, 'error');
            }
            throw error;
        }
    };

    const fileToBase64 = (file: File): Promise<string> => {
        return new Promise((resolve, reject) => {
            if (file.type.startsWith('image/')) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    const img = new Image();
                    img.onload = () => {
                        const canvas = document.createElement('canvas');
                        let { width, height } = img;
                        const MAX_SIZE = 600;
                        if (width > height) {
                            if (width > MAX_SIZE) {
                                height *= MAX_SIZE / width;
                                width = MAX_SIZE;
                            }
                        } else if (height > MAX_SIZE) {
                            width *= MAX_SIZE / height;
                            height = MAX_SIZE;
                        }
                        canvas.width = width;
                        canvas.height = height;
                        const ctx = canvas.getContext('2d');
                        if (ctx) ctx.drawImage(img, 0, 0, width, height);
                        resolve(canvas.toDataURL('image/jpeg', 0.6).split(',')[1]);
                    };
                    img.onerror = reject;
                    img.src = e.target?.result as string;
                };
                reader.onerror = reject;
                reader.readAsDataURL(file);
            } else {
                const reader = new FileReader();
                reader.onload = () => resolve((reader.result as string).split(',')[1]);
                reader.onerror = reject;
                reader.readAsDataURL(file);
            }
        });
    };

    const addToQueue = async (item: Omit<QueueItem, 'id' | 'status'>) => {
        const fileName = item.file ? item.file.name : `Captura-${new Date().toLocaleTimeString()}`;
        try {
            let base64 = item.base64;
            let mimeType = item.mimeType;
            if (item.file && !base64) {
                base64 = await fileToBase64(item.file);
                mimeType = item.file.type.startsWith('image/') ? 'image/jpeg' : item.file.type;
            }

            await addDoc(collection(db, 'ojo_magico_queue'), {
                fileName,
                status: 'pending',
                createdAt: Date.now(),
                base64: base64 || null,
                mimeType: mimeType || null,
                uploaderSessionId: sessionStorage.getItem('sessionId') || '',
            });
        } catch (e) {
            console.error('Error al encolar en firestore', e);
            showNotification('Error de conexión o archivo muy grande', 'error');
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            Array.from(e.target.files).forEach((file) => {
                addToQueue({ file });
            });
            showNotification(`${e.target.files.length} archivo(s) agregado(s) a la cola...`, 'success');
        }
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            Array.from(e.dataTransfer.files).forEach((file) => {
                addToQueue({ file });
            });
            showNotification(
                `${e.dataTransfer.files.length} archivo(s) agregado(s) a la cola...`,
                'success'
            );
        }
    };

    const onDragOver = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragOver(true);
    };

    const onDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragOver(false);
    };

    const queueCount = queue.filter((q) => q.status === 'pending' || q.status === 'processing').length;
    const zoneClass = `${styles.ojoZone} ${isDragOver ? styles.ojoZoneActive : ''} ${
        isQuotaPaused ? styles.ojoZoneError : ''
    }`;

    return (
        <div>
            <div
                onDrop={onDrop}
                onDragOver={onDragOver}
                onDragLeave={onDragLeave}
                onClick={() => fileInputRef.current?.click()}
                className={zoneClass}
            >
                <input
                    type="file"
                    accept="image/*,.pdf"
                    multiple
                    ref={fileInputRef}
                    className={styles.hiddenInput}
                    onChange={handleFileChange}
                />

                <div className={styles.ojoIcon}>
                    {isQuotaPaused ? (
                        <FileText size={18} style={{ color: 'var(--color-danger)' }} />
                    ) : isExtracting ? (
                        <Loader2 size={18} />
                    ) : (
                        <UploadCloud size={18} />
                    )}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                    <div className={dv.primaryCell} style={{ fontSize: 'var(--text-sm)' }}>
                        {isQuotaPaused
                            ? 'Ojo Mágico Pausado'
                            : isExtracting
                              ? 'Ojo Mágico Trabajando'
                              : 'Ojo Mágico (OCR)'}
                    </div>
                    <div className={dv.mutedCell}>
                        {isQuotaPaused
                            ? `Pausa por límite (${queueCount} pendientes)`
                            : isExtracting
                              ? `Procesando ${queueCount} factura(s)...`
                              : 'Arrastrá facturas o subí foto'}
                    </div>
                </div>

                <div className={dv.actionGroup}>
                    {isQuotaPaused ? (
                        <Button
                            variant="danger"
                            size="sm"
                            onClick={(e) => {
                                e.stopPropagation();
                                setIsQuotaPaused(false);
                            }}
                        >
                            Reintentar
                        </Button>
                    ) : (
                        <Button
                            size="sm"
                            title="Tomar Foto"
                            onClick={(e) => {
                                e.stopPropagation();
                                startCamera();
                            }}
                        >
                            <Camera size={14} />
                        </Button>
                    )}

                    {queue.length > 0 && (
                        <Button
                            variant={showQueueUI ? 'primary' : 'secondary'}
                            size="sm"
                            title="Ver Cola de Procesos"
                            onClick={(e) => {
                                e.stopPropagation();
                                setShowQueueUI(!showQueueUI);
                            }}
                        >
                            <List size={14} />
                        </Button>
                    )}
                </div>
            </div>

            {showQueueUI && (
                <OjoMagicoQueueModal
                    isOpen={showQueueUI}
                    onClose={() => setShowQueueUI(false)}
                    queue={queue}
                />
            )}

            <Modal isOpen={isCameraModalOpen} onClose={stopCamera} title="Capturar Factura">
                <div className={dv.form}>
                    <div className={styles.cameraBox}>
                        {!capturedImage ? (
                            <>
                                <video
                                    ref={videoRef}
                                    autoPlay
                                    playsInline
                                    muted
                                    className={styles.cameraMedia}
                                />
                                <div className={styles.shutterRow}>
                                    <button
                                        type="button"
                                        onClick={capturePhoto}
                                        className={styles.shutterBtn}
                                        aria-label="Tomar foto"
                                    />
                                </div>
                            </>
                        ) : (
                            <>
                                <img src={capturedImage} alt="Captura" className={styles.cameraMedia} />
                                <div style={{ position: 'absolute', top: 12, right: 12 }}>
                                    <Button
                                        variant="danger"
                                        size="sm"
                                        onClick={() => setCapturedImage(null)}
                                        title="Descartar foto"
                                    >
                                        <X size={16} />
                                    </Button>
                                </div>
                            </>
                        )}
                    </div>

                    <div className={dv.formFooter}>
                        <Button variant="secondary" onClick={stopCamera}>
                            Cancelar
                        </Button>
                        {capturedImage && (
                            <Button onClick={handleConfirmPhoto}>
                                <Check size={14} /> Agregar a Cola
                            </Button>
                        )}
                    </div>
                </div>
                <canvas ref={canvasRef} className={styles.hiddenInput} />
            </Modal>
        </div>
    );
};
