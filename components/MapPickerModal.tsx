import React, { useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import Modal from './Modal';
import LeafletMap from './LeafletMap';
import { Button, Input } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';

interface MapPickerModalProps {
  initialLat?: number;
  initialLng?: number;
  initialAddress: string;
  onConfirm: (lat: number, lng: number, address: string) => void;
  onClose: () => void;
  title?: string;
}

const MapPickerModal: React.FC<MapPickerModalProps> = ({
  initialLat,
  initialLng,
  initialAddress,
  onConfirm,
  onClose,
  title = 'Ubicación',
}) => {
  const [currentPos, setCurrentPos] = useState<{ lat: number; lng: number } | null>(
    initialLat && initialLng ? { lat: initialLat, lng: initialLng } : null
  );
  const [previewAddress, setPreviewAddress] = useState<string>(initialAddress);
  const [searchQuery, setSearchQuery] = useState<string>(initialAddress);
  const [isSearching, setIsSearching] = useState(false);
  const [isResolvingAddress, setIsResolvingAddress] = useState(false);
  const [overwriteAddress, setOverwriteAddress] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    try {
      const q = searchQuery.toLowerCase().includes('argentina') ? searchQuery : `${searchQuery}, Argentina`;
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=1`);
      const data = await response.json();

      if (data && data.length > 0) {
        setCurrentPos({ lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) });
        setPreviewAddress(data[0].display_name);
      } else {
        setPreviewAddress('Dirección no encontrada.');
      }
    } catch (error) {
      console.error('Error en búsqueda:', error);
    } finally {
      setIsSearching(false);
    }
  };

  const handleMapPositionChange = async (lat: number, lng: number) => {
    setCurrentPos({ lat, lng });
    setIsResolvingAddress(true);
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
      const data = await response.json();

      if (data && data.address) {
        const road = data.address.road || '';
        const number = data.address.house_number || '';
        const city = data.address.city || data.address.town || data.address.village || data.address.state_district || '';
        setPreviewAddress(road ? `${road} ${number}${city ? `, ${city}` : ''}`.trim() : data.display_name);
      }
    } catch (error) {
      console.error('Error obteniendo dirección:', error);
    } finally {
      setIsResolvingAddress(false);
    }
  };

  const handleConfirm = () => {
    if (currentPos) {
      const finalAddress = overwriteAddress ? previewAddress : initialAddress;
      onConfirm(currentPos.lat, currentPos.lng, finalAddress);
    }
    onClose();
  };

  return (
    <Modal isOpen={true} onClose={onClose}>
      <div className={dv.form}>
        <h3 className={dv.title}>{title}</h3>

        <form onSubmit={handleSearch} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'end' }}>
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar calle, altura y ciudad..."
            autoFocus={!initialLat}
          />
          <Button type="submit" disabled={isSearching || !searchQuery} title="Buscar en el mapa" aria-label="Buscar en el mapa">
            {isSearching ? <Loader2 size={16} /> : <Search size={16} />}
          </Button>
        </form>

        <LeafletMap
          initialLat={currentPos?.lat}
          initialLng={currentPos?.lng}
          editMode={true}
          onPositionChange={handleMapPositionChange}
          height="380px"
        />

        <div style={{ padding: 'var(--space-3)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)', background: 'var(--color-surface-muted)' }}>
          <p className={dv.kpiLabel}>Dirección detectada por GPS</p>
          <p className={dv.primaryCell} style={{ margin: '2px 0 8px', fontSize: 'var(--text-sm)' }}>
            {isResolvingAddress
              ? 'Obteniendo dirección exacta...'
              : (previewAddress || 'Mové el pin o buscá una dirección...')}
          </p>
          <label className={dv.checkRow} style={{ paddingTop: 8, borderTop: '1px solid var(--color-border)' }}>
            <input
              type="checkbox"
              checked={overwriteAddress}
              onChange={(e) => setOverwriteAddress(e.target.checked)}
              style={{ width: 16, height: 16, accentColor: 'var(--color-brand-600)' }}
            />
            <span style={{ fontSize: 'var(--text-xs)' }}>
              Actualizar el texto de la dirección con este resultado
            </span>
          </label>
        </div>

        <div className={dv.formFooter}>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleConfirm} disabled={!currentPos}>Confirmar ubicación</Button>
        </div>
      </div>
    </Modal>
  );
};

export default MapPickerModal;
