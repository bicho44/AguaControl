import React, { useState, useMemo } from 'react';
import { Edit2, Trash2, Eye, Plus, Upload } from 'lucide-react';
import { useDataStore } from '../../hooks/useDataStore';
import { Button, Card, Input } from '../../src/shared/ui';
import Modal from '../../components/Modal';
import SearchableSelect from '../../components/SearchableSelect';
import { Proveedor } from '../../types';
import { collection, addDoc, updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { useNotification } from '../../context/NotificationContext';
import { ProveedorCuentaCorriente } from './ProveedorCuentaCorriente';
import dv from '../../src/shared/ui/DataView.module.css';

export const ProveedoresList: React.FC = () => {
    const { proveedores, clientes } = useDataStore();
    const { showNotification } = useNotification();
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedProveedor, setSelectedProveedor] = useState<Proveedor | null>(null);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<Proveedor | null>(null);
    const [clienteToImportId, setClienteToImportId] = useState('');
    const [editingItem, setEditingItem] = useState<Proveedor | null>(null);
    const [formData, setFormData] = useState<Partial<Proveedor>>({
        nombre: '',
        cuit: '',
        telefono: '',
        email: '',
        direccion: '',
        activo: true,
    });

    const clienteOptions = useMemo(
        () =>
            clientes.map((c) => ({
                value: c.id,
                label: `${c.nombre} ${c.cuit ? `(${c.cuit})` : ''}`,
            })),
        [clientes]
    );

    const filteredProveedores = useMemo(() => {
        const term = searchTerm.toLowerCase();
        return proveedores
            .filter(
                (p) =>
                    p.nombre.toLowerCase().includes(term) ||
                    (p.cuit && p.cuit.includes(searchTerm))
            )
            .sort((a, b) => a.nombre.toLowerCase().localeCompare(b.nombre.toLowerCase()));
    }, [proveedores, searchTerm]);

    const handleSave = async () => {
        if (!formData.nombre) {
            showNotification('El nombre es obligatorio', 'error');
            return;
        }

        try {
            if (editingItem) {
                await updateDoc(doc(db, 'proveedores', editingItem.id), formData);
                showNotification('Proveedor actualizado', 'success');
            } else {
                await addDoc(collection(db, 'proveedores'), formData);
                showNotification('Proveedor creado', 'success');
            }
            setIsModalOpen(false);
        } catch (e) {
            console.error(e);
            showNotification('Error al guardar proveedor', 'error');
        }
    };

    const handleImportCliente = async () => {
        if (!clienteToImportId) {
            showNotification('Debe seleccionar un cliente', 'error');
            return;
        }

        const cliente = clientes.find((c) => c.id === clienteToImportId);
        if (!cliente) return;

        const exists = proveedores.find(
            (p) =>
                p.nombre.toLowerCase().trim() === cliente.nombre.toLowerCase().trim() ||
                (p.cuit && p.cuit === cliente.cuit)
        );
        if (exists) {
            showNotification('Ya existe un proveedor con ese nombre o CUIT', 'error');
            return;
        }

        try {
            await addDoc(collection(db, 'proveedores'), {
                nombre: cliente.nombre,
                cuit: cliente.cuit || '',
                telefono: cliente.telefonos && cliente.telefonos.length > 0 ? cliente.telefonos[0] : '',
                email: cliente.emails && cliente.emails.length > 0 ? cliente.emails[0] : '',
                direccion:
                    cliente.sucursales && cliente.sucursales.length > 0
                        ? cliente.sucursales[0].direccion
                        : '',
                activo: true,
            });
            showNotification('Cliente importado como Proveedor', 'success');
            setIsImportModalOpen(false);
            setClienteToImportId('');
        } catch (e) {
            console.error(e);
            showNotification('Error al importar cliente', 'error');
        }
    };

    const handleDeleteConfirmed = async () => {
        if (!deleteTarget) return;
        try {
            await deleteDoc(doc(db, 'proveedores', deleteTarget.id));
            showNotification('Proveedor eliminado', 'success');
            setDeleteTarget(null);
        } catch (error) {
            console.error(error);
            showNotification('Error al eliminar', 'error');
        }
    };

    const openEdit = (prov: Proveedor, e: React.MouseEvent) => {
        e.stopPropagation();
        setEditingItem(prov);
        setFormData(prov);
        setIsModalOpen(true);
    };

    const openNew = () => {
        setEditingItem(null);
        setFormData({ nombre: '', cuit: '', telefono: '', email: '', direccion: '', activo: true });
        setIsModalOpen(true);
    };

    if (selectedProveedor) {
        return (
            <ProveedorCuentaCorriente
                proveedor={selectedProveedor}
                onBack={() => setSelectedProveedor(null)}
            />
        );
    }

    return (
        <div className={dv.container}>
            <div className={dv.toolbar}>
                <div className={dv.searchWrap}>
                    <Input
                        type="search"
                        placeholder="Buscar proveedor o CUIT..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
                <div className={dv.toolbarGroup}>
                    <Button variant="secondary" onClick={() => setIsImportModalOpen(true)}>
                        <Upload size={15} /> Importar Cliente
                    </Button>
                    <Button onClick={openNew}>
                        <Plus size={15} /> Nuevo Proveedor
                    </Button>
                </div>
            </div>

            <Card compact>
                <div className={dv.tableWrap}>
                    <table className={dv.table}>
                        <thead>
                            <tr>
                                <th>Nombre / Razón Social</th>
                                <th>CUIT</th>
                                <th>Contacto</th>
                                <th className={dv.right}>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredProveedores.map((p) => (
                                <tr
                                    key={p.id}
                                    style={{ cursor: 'pointer' }}
                                    onClick={() => setSelectedProveedor(p)}
                                >
                                    <td className={dv.primaryCell}>{p.nombre}</td>
                                    <td className={dv.mono}>{p.cuit || '-'}</td>
                                    <td className={dv.mutedCell}>
                                        {p.telefono && <div>Tel: {p.telefono}</div>}
                                        {p.email && <div>Mail: {p.email}</div>}
                                    </td>
                                    <td className={dv.right}>
                                        <div className={dv.actionGroup}>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                title="Ver cuenta corriente"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setSelectedProveedor(p);
                                                }}
                                            >
                                                <Eye size={14} />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                title="Editar"
                                                onClick={(e) => openEdit(p, e)}
                                            >
                                                <Edit2 size={14} />
                                            </Button>
                                            <Button
                                                variant="danger"
                                                size="sm"
                                                title="Eliminar"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setDeleteTarget(p);
                                                }}
                                            >
                                                <Trash2 size={14} />
                                            </Button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {filteredProveedores.length === 0 && (
                                <tr>
                                    <td colSpan={4} className={dv.empty}>
                                        No se encontraron proveedores.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingItem ? 'Editar Proveedor' : 'Nuevo Proveedor'}
            >
                <div className={dv.form}>
                    <Input
                        label="Nombre o Razón Social *"
                        value={formData.nombre || ''}
                        onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                        autoFocus
                    />
                    <Input
                        label="CUIT"
                        value={formData.cuit || ''}
                        onChange={(e) => setFormData({ ...formData, cuit: e.target.value })}
                    />
                    <div className={dv.grid2}>
                        <Input
                            label="Teléfono"
                            value={formData.telefono || ''}
                            onChange={(e) => setFormData({ ...formData, telefono: e.target.value })}
                        />
                        <Input
                            label="Email"
                            type="email"
                            value={formData.email || ''}
                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        />
                    </div>
                    <Input
                        label="Dirección"
                        value={formData.direccion || ''}
                        onChange={(e) => setFormData({ ...formData, direccion: e.target.value })}
                    />
                    <Input
                        label="Ingresos Brutos"
                        value={formData.ingresosBrutos || ''}
                        onChange={(e) => setFormData({ ...formData, ingresosBrutos: e.target.value })}
                    />
                    <div className={dv.formFooter}>
                        <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
                            Cancelar
                        </Button>
                        <Button onClick={handleSave}>Guardar</Button>
                    </div>
                </div>
            </Modal>

            <Modal
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                title="Importar Cliente como Proveedor"
            >
                <div className={dv.form}>
                    <p className={dv.subtitle}>
                        Seleccione un cliente existente para agregarlo a la lista de proveedores. Se
                        copiarán sus datos de contacto y CUIT.
                    </p>
                    <SearchableSelect
                        label="Seleccionar Cliente"
                        options={clienteOptions}
                        value={clienteToImportId}
                        onChange={setClienteToImportId}
                    />
                    <div className={dv.formFooter}>
                        <Button variant="secondary" onClick={() => setIsImportModalOpen(false)}>
                            Cancelar
                        </Button>
                        <Button onClick={handleImportCliente}>Importar como Proveedor</Button>
                    </div>
                </div>
            </Modal>

            <Modal
                isOpen={!!deleteTarget}
                onClose={() => setDeleteTarget(null)}
                title="Eliminar Proveedor"
            >
                <div className={dv.form}>
                    <p className={dv.mutedCell} style={{ fontSize: 'var(--text-sm)' }}>
                        ¿Seguro que desea eliminar a <strong>{deleteTarget?.nombre}</strong>?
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

export default ProveedoresList;
