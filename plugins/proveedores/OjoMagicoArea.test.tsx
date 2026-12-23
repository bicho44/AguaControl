import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { OjoMagicoArea } from './OjoMagicoArea';
import { useDataStore } from '../../hooks/useDataStore';
import { useNotification } from '../../context/NotificationContext';
import * as ocrService from './ocrService';
import { addDoc } from 'firebase/firestore';

vi.mock('../../hooks/useDataStore');
vi.mock('../../context/NotificationContext');
vi.mock('../../firebase/config', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  addDoc: vi.fn().mockResolvedValue({ id: 'new_doc_id' }),
  doc: vi.fn(),
  updateDoc: vi.fn(),
  deleteDoc: vi.fn(),
  getFirestore: vi.fn(),
  onSnapshot: vi.fn().mockImplementation((_query, cb) => {
    cb({ docs: [] });
    return () => {};
  }),
  query: vi.fn(),
  orderBy: vi.fn(),
  limit: vi.fn(),
}));

vi.mock('./ocrService', () => ({
  extractFacturaData: vi.fn(),
}));

describe('OjoMagicoArea Component', () => {
  beforeEach(() => {
    (useNotification as any).mockReturnValue({ showNotification: vi.fn() });
    (useDataStore as any).mockReturnValue({
      proveedores: [{ id: 'p1', nombre: 'Test Proveedor', cuit: '30-12345678-9' }],
      clientes: [],
      facturasProveedor: [],
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('renders correctly', () => {
    render(<OjoMagicoArea />);
    expect(screen.getByText(/Ojo Mágico/i)).toBeDefined();
    expect(screen.getByTitle(/Tomar Foto/i)).toBeDefined();
  });

  it('enqueues uploaded PDF file in ojo_magico_queue', async () => {
    class MockFileReader {
      result = 'data:application/pdf;base64,dummy';
      onload: any;
      readAsDataURL() {
        setTimeout(() => {
          if (this.onload) this.onload({ target: { result: this.result } });
        }, 5);
      }
    }
    vi.stubGlobal('FileReader', MockFileReader);

    const { container } = render(<OjoMagicoArea />);
    const fileInput = container.querySelector('input[type="file"]')!;
    const file = new File(['dummy'], 'factura.pdf', { type: 'application/pdf' });

    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(addDoc).toHaveBeenCalled();
    });
  });
});
