import React, { useState, useMemo } from 'react';
import { Eye, Edit, Trash2, CheckCircle2, FileDown, Plus, X } from 'lucide-react';
import { useDataStore } from '../../hooks/useDataStore';
import { Button, Card, Input, Select } from '../../src/shared/ui';
import { formatCurrency } from '../../src/shared/utils/format';
import SearchableSelect from '../../components/SearchableSelect';
import Modal from '../../components/Modal';
import { FacturaProveedor, EstadoFacturaProveedor } from '../../types';
import { collection, addDoc, updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { useNotification } from '../../context/NotificationContext';
import { getLocalDateString } from '../../utils/dateUtils';
import { PagoProveedorModal } from './PagoProveedorModal';
import { FacturaPreviewModal } from './FacturaPreviewModal';
// @ts-ignore
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import dv from '../../src/shared/ui/DataView.module.css';
import styles from './Proveedores.module.css';

export const formatFacturaNumber = (f: Partial<FacturaProveedor>) => {
    if (f.puntoVenta !== undefined && f.numeroComprobante !== undefined) {
        return `${f.puntoVenta.toString().padStart(4, '0')}-${f.numeroComprobante.toString().padStart(8, '0')}`;
    }
    return f.numero || 'S/N';
};

export const FacturasList: React.FC<{ pendingOnly?: boolean }> = ({ pendingOnly = false }) => {
    const { facturasProveedor, proveedores, empresaSettings } = useDataStore();
    const { showNotification } = useNotification();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isPagoModalOpen, setIsPagoModalOpen] = useState(false);
    const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<FacturaProveedor | null>(null);
    const [selectedFacturaForPago, setSelectedFacturaForPago] = useState<FacturaProveedor | null>(null);
    const [selectedFacturaForPreview, setSelectedFacturaForPreview] = useState<FacturaProveedor | null>(null);
    const [editingItem, setEditingItem] = useState<FacturaProveedor | null>(null);
    const [formData, setFormData] = useState<Partial<FacturaProveedor>>({
        proveedorId: '',
        puntoVenta: 0,
        numeroComprobante: 0,
        tipoComprobante: 'A',
        fechaEmision: getLocalDateString(new Date()),
        fechaVencimiento: getLocalDateString(new Date()),
        subtotalNeto: 0,
        importeIva: 0,
        alicuotaIva: 21,
        alicuotasIva: [],
        percepciones: 0,
        otrosImpuestos: [],
        total: 0,
        estado: EstadoFacturaProveedor.PENDIENTE,
        items: [],
    });

    const [filtroProveedorId, setFiltroProveedorId] = useState<string>('');
    const [filtroFechaDesde, setFiltroFechaDesde] = useState<string>('');
    const [filtroFechaHasta, setFiltroFechaHasta] = useState<string>('');
    const [filtroBusqueda, setFiltroBusqueda] = useState<string>('');

    const proveedoresOptions = useMemo(() => {
        const sortedProveedores = [...proveedores].sort((a, b) =>
            a.nombre.toLowerCase().localeCompare(b.nombre.toLowerCase())
        );
        return [
            { value: '', label: 'Todos los Proveedores' },
            ...sortedProveedores.map((p) => ({ value: p.id, label: p.nombre })),
        ];
    }, [proveedores]);

    const filteredFacturas = useMemo(() => {
        let result = facturasProveedor;
        if (pendingOnly) {
            result = result.filter(
                (f) =>
                    f.estado === EstadoFacturaProveedor.PENDIENTE ||
                    f.estado === EstadoFacturaProveedor.PAGADO_PARCIAL
            );
        } else {
            if (filtroProveedorId) {
                result = result.filter((f) => f.proveedorId === filtroProveedorId);
            }
            if (filtroFechaDesde) {
                result = result.filter((f) => f.fechaEmision >= filtroFechaDesde);
            }
            if (filtroFechaHasta) {
                result = result.filter((f) => f.fechaEmision <= filtroFechaHasta);
            }
            if (filtroBusqueda) {
                const term = filtroBusqueda.toLowerCase();
                result = result.filter((f) => {
                    const numFact = formatFacturaNumber(f).toLowerCase();
                    const prov = proveedores.find((p) => p.id === f.proveedorId)?.nombre.toLowerCase() || '';
                    return numFact.includes(term) || prov.includes(term);
                });
            }
        }
        return [...result].sort((a, b) => b.fechaEmision.localeCompare(a.fechaEmision));
    }, [
        facturasProveedor,
        pendingOnly,
        filtroProveedorId,
        filtroFechaDesde,
        filtroFechaHasta,
        filtroBusqueda,
        proveedores,
    ]);

    const calculateTotal = (data: Partial<FacturaProveedor>) => {
        const neto = parseFloat(String(data.subtotalNeto || 0));
        let totalIva = 0;

        if (data.alicuotasIva && data.alicuotasIva.length > 0) {
            totalIva = data.alicuotasIva.reduce(
                (acc, curr) => acc + parseFloat(String(curr.importe || 0)),
                0
            );
        } else {
            totalIva = parseFloat(String(data.importeIva || 0));
        }

        let totalOtros = 0;
        if (data.otrosImpuestos && data.otrosImpuestos.length > 0) {
            totalOtros = data.otrosImpuestos.reduce(
                (acc, curr) => acc + parseFloat(String(curr.monto || 0)),
                0
            );
        } else {
            totalOtros = parseFloat(String(data.percepciones || 0));
        }

        return Number((neto + totalIva + totalOtros).toFixed(2));
    };

    const addIva = () => {
        const currentIvas = Array.isArray(formData.alicuotasIva) ? formData.alicuotasIva : [];
        const updated = [...currentIvas, { alicuota: 21, importe: 0 }];
        const nextData = { ...formData, alicuotasIva: updated };
        setFormData({ ...nextData, total: calculateTotal(nextData) });
    };

    const removeIva = (index: number) => {
        const currentIvas = Array.isArray(formData.alicuotasIva) ? formData.alicuotasIva : [];
        const updated = currentIvas.filter((_, i) => i !== index);
        const nextData = { ...formData, alicuotasIva: updated };
        setFormData({ ...nextData, total: calculateTotal(nextData) });
    };

    const updateIva = (index: number, field: string, value: number) => {
        const currentIvas = Array.isArray(formData.alicuotasIva) ? formData.alicuotasIva : [];
        const updated = [...currentIvas];
        updated[index] = { ...updated[index], [field]: value };
        const nextData = { ...formData, alicuotasIva: updated };
        setFormData({ ...nextData, total: calculateTotal(nextData) });
    };

    const addTax = () => {
        const currentTaxes = Array.isArray(formData.otrosImpuestos) ? formData.otrosImpuestos : [];
        const updated = [...currentTaxes, { nombre: '', monto: 0 }];
        const nextData = { ...formData, otrosImpuestos: updated };
        setFormData({ ...nextData, total: calculateTotal(nextData) });
    };

    const removeTax = (index: number) => {
        const currentTaxes = Array.isArray(formData.otrosImpuestos) ? formData.otrosImpuestos : [];
        const updated = currentTaxes.filter((_, i) => i !== index);
        const nextData = { ...formData, otrosImpuestos: updated };
        setFormData({ ...nextData, total: calculateTotal(nextData) });
    };

    const updateTax = (index: number, field: string, value: any) => {
        const currentTaxes = Array.isArray(formData.otrosImpuestos) ? formData.otrosImpuestos : [];
        const updated = [...currentTaxes];
        updated[index] = { ...updated[index], [field]: value };
        const nextData = { ...formData, otrosImpuestos: updated };
        setFormData({ ...nextData, total: calculateTotal(nextData) });
    };

    const handleSave = async () => {
        if (
            !formData.proveedorId ||
            formData.puntoVenta === undefined ||
            formData.numeroComprobante === undefined ||
            !formData.total
        ) {
            showNotification('Proveedor, punto de venta, número y total son obligatorios', 'error');
            return;
        }

        const dataToSave = {
            ...formData,
            saldoPagar: editingItem
                ? formData.total! - (editingItem.total - editingItem.saldoPagar)
                : formData.total,
        };

        try {
            if (editingItem) {
                await updateDoc(doc(db, 'facturas_proveedor', editingItem.id), dataToSave);
                showNotification('Factura actualizada', 'success');
            } else {
                await addDoc(collection(db, 'facturas_proveedor'), dataToSave);
                showNotification('Factura registrada', 'success');
            }
            setIsModalOpen(false);
        } catch (e) {
            console.error(e);
            showNotification('Error al guardar factura', 'error');
        }
    };

    const handleDeleteConfirmed = async () => {
        if (!deleteTarget) return;
        try {
            await deleteDoc(doc(db, 'facturas_proveedor', deleteTarget.id));
            showNotification('Factura eliminada', 'success');
            setDeleteTarget(null);
        } catch (e) {
            console.error(e);
            showNotification('Error al eliminar', 'error');
        }
    };

    const openEdit = (fac: FacturaProveedor) => {
        setEditingItem(fac);
        setFormData({
            ...fac,
            alicuotasIva: fac.alicuotasIva || [],
            otrosImpuestos: fac.otrosImpuestos || [],
        });
        setIsModalOpen(true);
    };

    const openNew = () => {
        setEditingItem(null);
        setFormData({
            proveedorId: '',
            numero: '',
            puntoVenta: 0,
            numeroComprobante: 0,
            tipoComprobante: 'A',
            fechaEmision: getLocalDateString(new Date()),
            fechaVencimiento: getLocalDateString(new Date()),
            subtotalNeto: 0,
            importeIva: 0,
            alicuotaIva: 21,
            alicuotasIva: [],
            percepciones: 0,
            otrosImpuestos: [],
            total: 0,
            estado: EstadoFacturaProveedor.PENDIENTE,
            items: [],
        });
        setIsModalOpen(true);
    };

    const handleExportCSV = () => {
        if (filteredFacturas.length === 0) {
            showNotification('No hay facturas para exportar', 'error');
            return;
        }

        const headers = [
            'Fecha Emision',
            'Fecha Vto',
            'Comprobante',
            'Numero',
            'Proveedor',
            'CUIT',
            'Neto',
            'IVA',
            'Alicuota',
            'Percepciones',
            'Total',
            'Estado',
        ].join(',');

        const facturasSorted = [...filteredFacturas].sort((a, b) => {
            const provA = (proveedores.find((p) => p.id === a.proveedorId)?.nombre || '').trim().toLowerCase();
            const provB = (proveedores.find((p) => p.id === b.proveedorId)?.nombre || '').trim().toLowerCase();
            if (provA !== provB) return provA.localeCompare(provB);
            if (a.fechaEmision !== b.fechaEmision) return a.fechaEmision.localeCompare(b.fechaEmision);
            return (a.numeroComprobante || 0) - (b.numeroComprobante || 0);
        });

        const rows = facturasSorted.map((f) => {
            const prop = proveedores.find((p) => p.id === f.proveedorId);
            return [
                f.fechaEmision,
                f.fechaVencimiento || '',
                f.tipoComprobante || 'A',
                formatFacturaNumber(f),
                prop?.nombre || 'Desconocido',
                prop?.cuit || '',
                f.subtotalNeto || 0,
                f.importeIva || 0,
                f.alicuotaIva || 21,
                f.percepciones || 0,
                f.total || 0,
                f.estado || '',
            ]
                .map((val) => `"${val}"`)
                .join(',');
        });

        const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement('a');
        link.setAttribute('href', encodedUri);
        link.setAttribute(
            'download',
            `informe_contador_facturas_${new Date().toISOString().split('T')[0]}.csv`
        );
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleExportPDF = () => {
        if (filteredFacturas.length === 0) {
            showNotification('No hay facturas para exportar', 'error');
            return;
        }

        const pdf = new jsPDF();

        if (empresaSettings.logo) {
            try {
                const imgProps = pdf.getImageProperties(empresaSettings.logo);
                const maxWidth = 40;
                const maxHeight = 25;
                const ratio = imgProps.width / imgProps.height;

                let imgWidth = maxWidth;
                let imgHeight = maxWidth / ratio;

                if (imgHeight > maxHeight) {
                    imgHeight = maxHeight;
                    imgWidth = maxHeight * ratio;
                }

                pdf.addImage(empresaSettings.logo, 'PNG', 196 - imgWidth, 10, imgWidth, imgHeight);
            } catch (e) {
                console.error('Error adding logo to PDF', e);
            }
        }

        pdf.setFontSize(22);
        pdf.setTextColor(0, 102, 204);
        pdf.setFont('helvetica', 'bold');
        pdf.text(empresaSettings.nombre || 'Distribuidora', 14, 20);

        pdf.setFontSize(14);
        pdf.setTextColor(100, 100, 100);
        pdf.setFont('helvetica', 'normal');
        pdf.text('Informe de Facturas de Proveedores', 14, 30);

        pdf.setFontSize(10);
        pdf.text(`Fecha de emisión del reporte: ${new Date().toLocaleDateString()}`, 14, 38);
        if (filtroFechaDesde || filtroFechaHasta) {
            pdf.text(`Período: ${filtroFechaDesde || 'Inicio'} al ${filtroFechaHasta || 'Fin'}`, 14, 43);
        }

        let grandTotalNeto = 0;
        let grandTotalIva = 0;
        let grandTotalPerc = 0;
        let grandTotalTotal = 0;

        filteredFacturas.forEach((f) => {
            grandTotalNeto += Number(f.subtotalNeto || 0);
            if (f.alicuotasIva && f.alicuotasIva.length > 0) {
                grandTotalIva += f.alicuotasIva.reduce((acc, curr) => acc + Number(curr.importe || 0), 0);
            } else {
                grandTotalIva += Number(f.importeIva || 0);
            }
            if (f.otrosImpuestos && f.otrosImpuestos.length > 0) {
                grandTotalPerc += f.otrosImpuestos.reduce((acc, curr) => acc + Number(curr.monto || 0), 0);
            } else {
                grandTotalPerc += Number(f.percepciones || 0);
            }
            grandTotalTotal += Number(f.total || 0);
        });

        pdf.setFillColor(245, 247, 250);
        pdf.roundedRect(14, 48, 182, 18, 2, 2, 'F');

        pdf.setFontSize(9);
        pdf.setTextColor(100, 100, 100);
        pdf.text('TOTAL NETO', 20, 55);
        pdf.text('TOTAL IVA', 65, 55);
        pdf.text('PERCEPCIONES', 110, 55);
        pdf.text('TOTAL GENERAL', 155, 55);

        pdf.setFontSize(11);
        pdf.setTextColor(0, 0, 0);
        pdf.text(`$${grandTotalNeto.toFixed(2)}`, 20, 61);
        pdf.text(`$${grandTotalIva.toFixed(2)}`, 65, 61);
        pdf.text(`$${grandTotalPerc.toFixed(2)}`, 110, 61);
        pdf.setFontSize(12);
        pdf.setTextColor(0, 102, 204);
        pdf.text(`$${grandTotalTotal.toFixed(2)}`, 155, 61);

        pdf.setTextColor(0, 0, 0);

        const groupedFacturas: Record<string, FacturaProveedor[]> = {};
        filteredFacturas.forEach((f) => {
            if (!groupedFacturas[f.proveedorId]) groupedFacturas[f.proveedorId] = [];
            groupedFacturas[f.proveedorId].push(f);
        });

        let currentY = 75;

        const sortedProviderIds = Object.keys(groupedFacturas).sort((a, b) => {
            const provA = (proveedores.find((p) => p.id === a)?.nombre || '').trim().toLowerCase();
            const provB = (proveedores.find((p) => p.id === b)?.nombre || '').trim().toLowerCase();
            return provA.localeCompare(provB);
        });

        sortedProviderIds.forEach((provId) => {
            const facturas = groupedFacturas[provId].sort((a, b) => {
                if (a.fechaEmision !== b.fechaEmision) return a.fechaEmision.localeCompare(b.fechaEmision);
                return (a.numeroComprobante || 0) - (b.numeroComprobante || 0);
            });
            const prop = proveedores.find((p) => p.id === provId);
            const provName = prop?.nombre || 'Proveedor Desconocido';

            if (currentY > 240) {
                pdf.addPage();
                currentY = 20;
            }

            pdf.setFontSize(12);
            pdf.setFont('helvetica', 'bold');
            pdf.text(`${provName}`, 14, currentY);
            currentY += 5;

            let subTotalNeto = 0;
            let subTotalIva = 0;
            let subTotalPerc = 0;
            let subTotalTotal = 0;

            const tableRows = facturas.map((f) => {
                const n = Number(f.subtotalNeto || 0);
                let i = 0;
                if (f.alicuotasIva && f.alicuotasIva.length > 0) {
                    i = f.alicuotasIva.reduce((acc, curr) => acc + Number(curr.importe || 0), 0);
                } else {
                    i = Number(f.importeIva || 0);
                }
                let p = 0;
                if (f.otrosImpuestos && f.otrosImpuestos.length > 0) {
                    p = f.otrosImpuestos.reduce((acc, curr) => acc + Number(curr.monto || 0), 0);
                } else {
                    p = Number(f.percepciones || 0);
                }
                const t = Number(f.total || 0);

                subTotalNeto += n;
                subTotalIva += i;
                subTotalPerc += p;
                subTotalTotal += t;

                return [
                    f.fechaEmision,
                    `${f.tipoComprobante} ${formatFacturaNumber(f)}`,
                    `$${n.toFixed(2)}`,
                    `$${i.toFixed(2)}`,
                    `$${p.toFixed(2)}`,
                    `$${t.toFixed(2)}`,
                ];
            });

            (pdf as any).autoTable({
                startY: currentY,
                head: [['Fecha', 'Comprobante', 'Neto', 'IVA', 'Perc.', 'Total']],
                body: tableRows,
                theme: 'grid',
                headStyles: { fillColor: [75, 85, 99], fontSize: 9 },
                styles: { fontSize: 8 },
                margin: { left: 14 },
            });

            currentY = (pdf as any).lastAutoTable.finalY + 6;

            const totalImpuestosSub = subTotalIva + subTotalPerc;
            pdf.setFontSize(8);
            pdf.setFont('helvetica', 'normal');
            pdf.setTextColor(100, 100, 100);
            pdf.text(
                `Subtotal Neto: $${subTotalNeto.toFixed(2)}  |  Total IVA: $${subTotalIva.toFixed(2)}  |  Percepciones/Otros: $${subTotalPerc.toFixed(2)}  |  Total Impuestos: $${totalImpuestosSub.toFixed(2)}`,
                14,
                currentY
            );
            currentY += 5;

            pdf.setFontSize(10);
            pdf.setFont('helvetica', 'bold');
            pdf.setTextColor(0, 0, 0);
            pdf.text(`Total ${provName}: $${subTotalTotal.toFixed(2)}`, 14, currentY);
            currentY += 12;
        });

        if (Object.keys(groupedFacturas).length > 1) {
            if (currentY > 260) {
                pdf.addPage();
                currentY = 20;
            }
            pdf.setDrawColor(200);
            pdf.line(14, currentY - 5, 196, currentY - 5);
            pdf.setFontSize(12);
            pdf.text(`TOTAL GENERAL: $${grandTotalTotal.toFixed(2)}`, 14, currentY);
        }

        pdf.save(`informe_facturas_agrupado_${new Date().toISOString().split('T')[0]}.pdf`);
    };

    const estadoBadgeClass = (estado: EstadoFacturaProveedor) => {
        if (estado === EstadoFacturaProveedor.PAGADO) return `${dv.badge} ${dv.badgeSuccess}`;
        if (estado === EstadoFacturaProveedor.PAGADO_PARCIAL) return `${dv.badge} ${dv.badgeWarning}`;
        if (estado === EstadoFacturaProveedor.PENDIENTE) return `${dv.badge} ${dv.badgeDanger}`;
        return `${dv.badge} ${dv.badgeMuted}`;
    };

    return (
        <div className={dv.container}>
            {!pendingOnly && (
                <div className={dv.headerRow}>
                    <h3 className={dv.title} style={{ fontSize: 'var(--text-lg)' }}>
                        Facturas Recibidas
                    </h3>
                    <div className={dv.toolbarGroup}>
                        <Button variant="secondary" onClick={handleExportCSV}>
                            <FileDown size={14} /> Exportar Contador
                        </Button>
                        <Button variant="secondary" onClick={handleExportPDF}>
                            <FileDown size={14} /> Resumen PDF
                        </Button>
                        <Button onClick={openNew}>
                            <Plus size={15} /> Ingresar Factura
                        </Button>
                    </div>
                </div>
            )}

            {!pendingOnly && (
                <Card compact>
                    <div className={styles.filterRow}>
                        <Input
                            type="search"
                            label="Buscar"
                            placeholder="Nro factura o proveedor..."
                            value={filtroBusqueda}
                            onChange={(e) => setFiltroBusqueda(e.target.value)}
                        />
                        <SearchableSelect
                            options={proveedoresOptions}
                            value={filtroProveedorId}
                            onChange={(v) => setFiltroProveedorId(v)}
                            label="Proveedor"
                            placeholder="Todos..."
                        />
                        <Input
                            type="date"
                            label="Desde"
                            value={filtroFechaDesde}
                            onChange={(e) => setFiltroFechaDesde(e.target.value)}
                        />
                        <Input
                            type="date"
                            label="Hasta"
                            value={filtroFechaHasta}
                            onChange={(e) => setFiltroFechaHasta(e.target.value)}
                        />
                        {(filtroProveedorId || filtroFechaDesde || filtroFechaHasta || filtroBusqueda) && (
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                    setFiltroProveedorId('');
                                    setFiltroFechaDesde('');
                                    setFiltroFechaHasta('');
                                    setFiltroBusqueda('');
                                }}
                            >
                                Limpiar
                            </Button>
                        )}
                    </div>
                </Card>
            )}

            {pendingOnly && (
                <h3 className={dv.title} style={{ fontSize: 'var(--text-lg)' }}>
                    Próximos Vencimientos (Facturas Impagas)
                </h3>
            )}

            <Card compact>
                <div className={dv.tableWrap}>
                    <table className={dv.table}>
                        <thead>
                            <tr>
                                <th>Emisión</th>
                                <th>Venc.</th>
                                <th>Proveedor</th>
                                <th>Número</th>
                                <th className={dv.right}>Importe</th>
                                <th className={dv.right}>Saldo</th>
                                <th>Estado</th>
                                <th className={dv.right}>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredFacturas.map((f) => {
                                const prov = proveedores.find((p) => p.id === f.proveedorId);
                                return (
                                    <tr key={f.id}>
                                        <td className={dv.mono}>{f.fechaEmision}</td>
                                        <td className={dv.mono}>{f.fechaVencimiento}</td>
                                        <td className={dv.primaryCell}>{prov?.nombre || 'Desconocido'}</td>
                                        <td className={dv.mono}>{formatFacturaNumber(f)}</td>
                                        <td className={dv.num}>{formatCurrency(f.total)}</td>
                                        <td className={`${dv.num} ${f.saldoPagar > 0 ? dv.numDanger : ''}`}>
                                            {formatCurrency(f.saldoPagar || 0)}
                                        </td>
                                        <td>
                                            <span className={estadoBadgeClass(f.estado)}>{f.estado}</span>
                                        </td>
                                        <td className={dv.right}>
                                            <div className={dv.actionGroup}>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    title="Ver"
                                                    onClick={() => {
                                                        setSelectedFacturaForPreview(f);
                                                        setIsPreviewModalOpen(true);
                                                    }}
                                                >
                                                    <Eye size={14} />
                                                </Button>
                                                {f.estado !== EstadoFacturaProveedor.PAGADO && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        title="Pagar"
                                                        onClick={() => {
                                                            setSelectedFacturaForPago(f);
                                                            setIsPagoModalOpen(true);
                                                        }}
                                                    >
                                                        <CheckCircle2 size={14} style={{ color: 'var(--color-success)' }} />
                                                    </Button>
                                                )}
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    title="Editar"
                                                    onClick={() => openEdit(f)}
                                                >
                                                    <Edit size={14} />
                                                </Button>
                                                <Button
                                                    variant="danger"
                                                    size="sm"
                                                    title="Eliminar"
                                                    onClick={() => setDeleteTarget(f)}
                                                >
                                                    <Trash2 size={14} />
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                            {filteredFacturas.length === 0 && (
                                <tr>
                                    <td colSpan={8} className={dv.empty}>
                                        No hay facturas cargadas en este período/filtro.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            <FacturaPreviewModal
                isOpen={isPreviewModalOpen}
                onClose={() => {
                    setIsPreviewModalOpen(false);
                    setSelectedFacturaForPreview(null);
                }}
                factura={selectedFacturaForPreview}
                proveedor={proveedores.find((p) => p.id === selectedFacturaForPreview?.proveedorId)}
            />

            <PagoProveedorModal
                isOpen={isPagoModalOpen}
                onClose={() => {
                    setIsPagoModalOpen(false);
                    setSelectedFacturaForPago(null);
                }}
                initialFacturaId={selectedFacturaForPago?.id}
                initialProveedorId={selectedFacturaForPago?.proveedorId}
            />

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingItem ? 'Editar Factura' : 'Ingresar Factura'}
                className={styles.wideModal}
            >
                <div className={dv.form}>
                    <SearchableSelect
                        label="Proveedor *"
                        options={proveedoresOptions}
                        value={formData.proveedorId || ''}
                        onChange={(v) => setFormData({ ...formData, proveedorId: v })}
                    />

                    <div className={dv.grid3}>
                        <Select
                            label="Tipo"
                            value={formData.tipoComprobante || 'A'}
                            onChange={(e) =>
                                setFormData({ ...formData, tipoComprobante: e.target.value as any })
                            }
                            options={[
                                { label: 'Factura A', value: 'A' },
                                { label: 'Factura B', value: 'B' },
                                { label: 'Factura C', value: 'C' },
                                { label: 'Factura M', value: 'M' },
                                { label: 'Factura X', value: 'X' },
                                { label: 'Ticket', value: 'Ticket' },
                            ]}
                        />
                        <Input
                            type="number"
                            label="Pto. Venta *"
                            value={formData.puntoVenta || ''}
                            onChange={(e) =>
                                setFormData({
                                    ...formData,
                                    puntoVenta: parseInt(e.target.value, 10) || 0,
                                })
                            }
                            autoFocus
                        />
                        <Input
                            type="number"
                            label="Nro. Comprobante *"
                            value={formData.numeroComprobante || ''}
                            onChange={(e) =>
                                setFormData({
                                    ...formData,
                                    numeroComprobante: parseInt(e.target.value, 10) || 0,
                                })
                            }
                        />
                    </div>

                    <div className={dv.grid2}>
                        <Input
                            label="Fecha Emisión"
                            type="date"
                            value={formData.fechaEmision || ''}
                            onChange={(e) => setFormData({ ...formData, fechaEmision: e.target.value })}
                        />
                        <Input
                            label="Fecha Vencimiento"
                            type="date"
                            value={formData.fechaVencimiento || ''}
                            onChange={(e) =>
                                setFormData({ ...formData, fechaVencimiento: e.target.value })
                            }
                        />
                    </div>

                    <div className={styles.modalSection}>
                        <div className={dv.headerRow}>
                            <h4 className={styles.sectionLabel}>Desglose de Importes</h4>
                            <div className={dv.actionGroup}>
                                <Button variant="secondary" size="sm" onClick={addIva}>
                                    + IVA
                                </Button>
                                <Button variant="secondary" size="sm" onClick={addTax}>
                                    + Imp/Perc
                                </Button>
                            </div>
                        </div>

                        <Input
                            label="Subtotal Neto ($)"
                            type="number"
                            value={formData.subtotalNeto || ''}
                            onChange={(e) => {
                                const nextData = {
                                    ...formData,
                                    subtotalNeto: parseFloat(e.target.value) || 0,
                                };
                                setFormData({ ...nextData, total: calculateTotal(nextData) });
                            }}
                        />

                        {(formData.alicuotasIva?.length || 0) > 0 ? (
                            <div className={dv.container} style={{ gap: 'var(--space-2)' }}>
                                <p className={styles.sectionLabel}>Detalle de IVA</p>
                                {formData.alicuotasIva?.map((iva, idx) => (
                                    <div key={idx} className={styles.inlineItemRow}>
                                        <Select
                                            label="Alícuota"
                                            value={String(iva.alicuota)}
                                            onChange={(e) =>
                                                updateIva(idx, 'alicuota', parseFloat(e.target.value))
                                            }
                                            options={[
                                                { label: '21%', value: '21' },
                                                { label: '10.5%', value: '10.5' },
                                                { label: '27%', value: '27' },
                                                { label: '0%', value: '0' },
                                            ]}
                                        />
                                        <Input
                                            label="Importe ($)"
                                            type="number"
                                            value={iva.importe || ''}
                                            onChange={(e) =>
                                                updateIva(idx, 'importe', parseFloat(e.target.value) || 0)
                                            }
                                        />
                                        <Button
                                            variant="danger"
                                            size="sm"
                                            onClick={() => removeIva(idx)}
                                            title="Eliminar IVA"
                                        >
                                            <X size={14} />
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className={dv.grid2}>
                                <Select
                                    label="Alícuota"
                                    value={String(formData.alicuotaIva || 21)}
                                    onChange={(e) =>
                                        setFormData({
                                            ...formData,
                                            alicuotaIva: parseFloat(e.target.value) || 0,
                                        })
                                    }
                                    options={[
                                        { label: '21%', value: '21' },
                                        { label: '10.5%', value: '10.5' },
                                        { label: '27%', value: '27' },
                                        { label: 'Exento', value: '0' },
                                    ]}
                                />
                                <Input
                                    label="Importe IVA ($)"
                                    type="number"
                                    value={formData.importeIva || ''}
                                    onChange={(e) => {
                                        const nextData = {
                                            ...formData,
                                            importeIva: parseFloat(e.target.value) || 0,
                                        };
                                        setFormData({ ...nextData, total: calculateTotal(nextData) });
                                    }}
                                />
                            </div>
                        )}

                        {(formData.otrosImpuestos?.length || 0) > 0 ? (
                            <div className={dv.container} style={{ gap: 'var(--space-2)' }}>
                                <p className={styles.sectionLabel}>Otros Impuestos / Percepciones</p>
                                {formData.otrosImpuestos?.map((imp, idx) => (
                                    <div key={idx} className={styles.inlineItemRow}>
                                        <Input
                                            label="Concepto"
                                            value={imp.nombre}
                                            onChange={(e) => updateTax(idx, 'nombre', e.target.value)}
                                            placeholder="Ej: IIBB"
                                        />
                                        <Input
                                            label="Monto ($)"
                                            type="number"
                                            value={imp.monto || ''}
                                            onChange={(e) =>
                                                updateTax(idx, 'monto', parseFloat(e.target.value) || 0)
                                            }
                                        />
                                        <Button
                                            variant="danger"
                                            size="sm"
                                            onClick={() => removeTax(idx)}
                                            title="Eliminar Impuesto"
                                        >
                                            <X size={14} />
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <Input
                                label="Percepciones/Imp. ($)"
                                type="number"
                                value={formData.percepciones || ''}
                                onChange={(e) => {
                                    const nextData = {
                                        ...formData,
                                        percepciones: parseFloat(e.target.value) || 0,
                                    };
                                    setFormData({ ...nextData, total: calculateTotal(nextData) });
                                }}
                            />
                        )}

                        <Input
                            label="Total ($) *"
                            type="number"
                            value={formData.total || ''}
                            onChange={(e) =>
                                setFormData({ ...formData, total: parseFloat(e.target.value) || 0 })
                            }
                        />
                    </div>

                    <div>
                        <label className={styles.fieldLabel}>Conceptos / Detalle (Markdown)</label>
                        <textarea
                            value={formData.observacionesMarkdown || ''}
                            onChange={(e) =>
                                setFormData({ ...formData, observacionesMarkdown: e.target.value })
                            }
                            className={dv.textarea}
                            placeholder="Detalle de items adquiridos (soporta Markdown)..."
                        />
                    </div>
                    <div>
                        <label className={styles.fieldLabel}>Notas Internas</label>
                        <textarea
                            value={formData.observaciones || ''}
                            onChange={(e) =>
                                setFormData({ ...formData, observaciones: e.target.value })
                            }
                            className={`${dv.textarea} ${styles.textareaSmall}`}
                            placeholder="Notas o referencias internas..."
                        />
                    </div>

                    <div className={dv.formFooter}>
                        <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
                            Cancelar
                        </Button>
                        <Button onClick={handleSave}>Guardar</Button>
                    </div>
                </div>
            </Modal>

            <Modal
                isOpen={!!deleteTarget}
                onClose={() => setDeleteTarget(null)}
                title="Eliminar Factura"
            >
                <div className={dv.form}>
                    <p className={dv.mutedCell} style={{ fontSize: 'var(--text-sm)' }}>
                        ¿Seguro que desea eliminar la factura{' '}
                        <strong>{deleteTarget ? formatFacturaNumber(deleteTarget) : ''}</strong>? Los
                        pagos asociados podrían quedar huérfanos.
                    </p>
                    <div className={dv.formFooter}>
                        <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
                            Cancelar
                        </Button>
                        <Button variant="danger" onClick={handleDeleteConfirmed}>
                            Eliminar
                        </Button>
                    </div>
                </div>
            </Modal>
        </div>
    );
};

export default FacturasList;
