import { apiFetch, ApiError } from '../../src/core/api/client';

/**
 * Envía el comprobante al proxy server-side `/api/v1/ocr/factura` usando el
 * ID Token de Firebase del usuario autenticado. De esta forma la clave
 * `GEMINI_API_KEY` nunca se expone en el bundle del navegador y `@google/genai`
 * no pesa en el chunk de Proveedores.
 */
export async function extractFacturaData(fileBase64: string, mimeType: string, retries = 3): Promise<any> {
  if (!fileBase64 || !mimeType) {
    throw new Error('Los datos del archivo son obligatorios para analizar la factura.');
  }

  try {
    const response = await apiFetch<{ data: any }>('/ocr/factura', {
      method: 'POST',
      body: JSON.stringify({ fileBase64, mimeType }),
    });

    if (!response?.data) {
      throw new Error('La IA no pudo procesar la imagen de la factura o no devolvió datos.');
    }

    return response.data;
  } catch (error: any) {
    console.error('Error en OCR Service:', error);

    if (error instanceof ApiError) {
      if (error.status === 503 && error.code === 'CONFIG_MISSING') {
        throw new Error(`Error de Configuración: ${error.message}`);
      }
      if (error.status === 503 || error.status === 502) {
        if (retries > 0 && error.message?.toLowerCase().includes('overloaded')) {
          await new Promise(resolve => setTimeout(resolve, 3000));
          return extractFacturaData(fileBase64, mimeType, retries - 1);
        }
        if (error.message?.toLowerCase().includes('overloaded')) {
          throw new Error('503_OVERLOADED');
        }
      }
      if (error.status === 429 || error.code === 'RATE_LIMITED') {
        throw new Error('429_QUOTA_EXCEEDED');
      }
      if (error.status === 401 || error.code === 'UNAUTHENTICATED') {
        throw new Error('Sesión expirada o no autenticada. Volvé a iniciar sesión.');
      }
      throw new Error('Error de Procesamiento: ' + error.message);
    }

    const msg = String(error?.message || '');
    if (msg.toLowerCase().includes('networkerror') || msg.toLowerCase().includes('failed to fetch')) {
      throw new Error('NETWORK_ERROR');
    }

    throw new Error('Error de Procesamiento: ' + (msg || 'No se pudo analizar la factura.'));
  }
}
