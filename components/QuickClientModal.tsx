import React, { useState } from 'react';
import { MapPin } from 'lucide-react';
import Modal from './Modal';
import { Button, Input } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';
import { useNotification } from '../context/NotificationContext';

interface QuickClientModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: { nombre: string; direccion: string; telefono: string; lat?: number; lng?: number }) => Promise<void>;
}

const QuickClientModal: React.FC<QuickClientModalProps> = ({ isOpen, onClose, onSave }) => {
  const [nombre, setNombre] = useState('');
  const [direccion, setDireccion] = useState('');
  const [telefono, setTelefono] = useState('');
  const [coords, setCoords] = useState<{ lat?: number; lng?: number }>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const { showNotification } = useNotification();

  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      showNotification('Tu navegador no soporta geolocalización', 'error');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        setCoords({ lat: latitude, lng: longitude });
        try {
          const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`);
          const data = await response.json();
          if (data && data.address) {
            const road = data.address.road || '';
            const houseNumber = data.address.house_number || '';
            const city = data.address.city || data.address.town || data.address.village || '';
            const estimatedAddr = `${road} ${houseNumber}${city ? `, ${city}` : ''}`.trim();
            setDireccion(estimatedAddr || data.display_name);
            showNotification('Dirección estimada por GPS', 'success');
          }
        } catch {
          showNotification('Error al ubicar dirección.', 'error');
        } finally {
          setIsLocating(false);
        }
      },
      () => {
        showNotification('Error GPS.', 'error');
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!nombre.trim()) return;
    setIsSaving(true);
    try {
      await onSave({ nombre, direccion, telefono, ...coords });
      setNombre('');
      setDireccion('');
      setTelefono('');
      setCoords({});
      onClose();
    } catch (error) {
      console.error(error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <form onSubmit={handleSubmit} className={dv.form}>
        <h3 className={dv.title}>Nuevo cliente rápido</h3>
        <Input label="Nombre del cliente" value={nombre} onChange={e => setNombre(e.target.value)} required />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'end' }}>
          <Input label="Dirección de entrega" value={direccion} onChange={e => setDireccion(e.target.value)} />
          <Button variant="secondary" onClick={handleGetLocation} disabled={isLocating} title="Obtener por GPS" aria-label="Obtener ubicación por GPS">
            <MapPin size={16} />
          </Button>
        </div>
        <Input label="Teléfono" value={telefono} onChange={e => setTelefono(e.target.value)} />
        <div className={dv.formFooter}>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" disabled={isSaving}>
            {isSaving ? 'Creando...' : 'Crear'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default QuickClientModal;
