import { describe, it, expect, vi, beforeEach } from 'vitest';
import { extractFacturaData } from './ocrService';
import { apiFetch, ApiError } from '../../src/core/api/client';
import { convertPdfBase64ToImages } from './pdfToImages';

vi.mock('../../src/core/api/client', async () => {
  const actual = await vi.importActual<typeof import('../../src/core/api/client')>(
    '../../src/core/api/client'
  );
  return {
    ...actual,
    apiFetch: vi.fn(),
  };
});

vi.mock('./pdfToImages', () => ({
  convertPdfBase64ToImages: vi.fn(),
}));

describe('ocrService (proxy /api/v1/ocr/factura)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('envía el archivo al proxy y devuelve data parseada', async () => {
    const mockData = {
      tipoComprobante: 'A',
      numero: '0001-00000123',
      total: 1210,
      importeIva: 210,
      proveedorNombre: 'PRUEBA SA',
    };
    vi.mocked(apiFetch).mockResolvedValue({ data: mockData });

    const result = await extractFacturaData('dummybase64', 'image/jpeg');

    expect(apiFetch).toHaveBeenCalledWith('/ocr/factura', {
      method: 'POST',
      body: JSON.stringify({ fileBase64: 'dummybase64', mimeType: 'image/jpeg' }),
    });
    expect(result).toEqual(mockData);
  });

  it('envía ocrConfig personalizado cuando está configurado en el plugin', async () => {
    const mockData = { tipoComprobante: 'B', total: 500 };
    vi.mocked(apiFetch).mockResolvedValue({ data: mockData });

    const result = await extractFacturaData('dummybase64', 'image/png', {
      provider: 'openai_compatible',
      baseUrl: 'https://openrouter.ai/api/v1',
      model: 'qwen/qwen2.5-vl-72b-instruct',
      apiKey: 'sk-test',
    });

    expect(convertPdfBase64ToImages).not.toHaveBeenCalled();
    expect(apiFetch).toHaveBeenCalledWith('/ocr/factura', {
      method: 'POST',
      body: JSON.stringify({
        fileBase64: 'dummybase64',
        mimeType: 'image/png',
        ocrConfig: {
          provider: 'openai_compatible',
          baseUrl: 'https://openrouter.ai/api/v1',
          model: 'qwen/qwen2.5-vl-72b-instruct',
          apiKey: 'sk-test',
        },
      }),
    });
    expect(result).toEqual(mockData);
  });

  it('convierte PDF a JPEG cuando el proveedor es openai_compatible', async () => {
    const rendered = [
      { fileBase64: 'page1b64', mimeType: 'image/jpeg' as const },
      { fileBase64: 'page2b64', mimeType: 'image/jpeg' as const },
    ];
    vi.mocked(convertPdfBase64ToImages).mockResolvedValue(rendered);
    vi.mocked(apiFetch).mockResolvedValue({ data: { total: 999 } });

    const result = await extractFacturaData('pdfb64', 'application/pdf', {
      provider: 'openai_compatible',
      baseUrl: 'https://api.groq.com/openai/v1',
      model: 'qwen/qwen3.8-27b',
      apiKey: 'gsk-test',
    });

    expect(convertPdfBase64ToImages).toHaveBeenCalledWith('pdfb64');
    expect(apiFetch).toHaveBeenCalledWith('/ocr/factura', {
      method: 'POST',
      body: JSON.stringify({
        fileBase64: 'page1b64',
        mimeType: 'image/jpeg',
        pages: rendered,
        ocrConfig: {
          provider: 'openai_compatible',
          baseUrl: 'https://api.groq.com/openai/v1',
          model: 'qwen/qwen3.8-27b',
          apiKey: 'gsk-test',
        },
      }),
    });
    expect(result).toEqual({ total: 999 });
  });

  it('envía PDF nativo sin convertir cuando el proveedor es gemini', async () => {
    vi.mocked(apiFetch).mockResolvedValue({ data: { total: 123 } });

    await extractFacturaData('pdfb64', 'application/pdf', {
      provider: 'gemini',
      model: 'gemini-3.1-flash-lite',
    });

    expect(convertPdfBase64ToImages).not.toHaveBeenCalled();
    expect(apiFetch).toHaveBeenCalledWith('/ocr/factura', {
      method: 'POST',
      body: JSON.stringify({
        fileBase64: 'pdfb64',
        mimeType: 'application/pdf',
        ocrConfig: {
          provider: 'gemini',
          baseUrl: '',
          model: 'gemini-3.1-flash-lite',
          apiKey: '',
        },
      }),
    });
  });

  it('mapea 429 del servidor a 429_QUOTA_EXCEEDED', async () => {
    vi.mocked(apiFetch).mockRejectedValue(
      new ApiError(429, { code: 'RATE_LIMITED', message: 'Quota exceeded' })
    );

    await expect(extractFacturaData('b64', 'image/jpeg')).rejects.toThrow('429_QUOTA_EXCEEDED');
  });

  it('mapea 503 CONFIG_MISSING a mensaje de configuración', async () => {
    vi.mocked(apiFetch).mockRejectedValue(
      new ApiError(503, { code: 'CONFIG_MISSING', message: 'GEMINI_API_KEY no configurada' })
    );

    await expect(extractFacturaData('b64', 'image/jpeg')).rejects.toThrow(/Error de Configuración/);
  });
});
