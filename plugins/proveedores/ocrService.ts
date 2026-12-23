import { apiFetch, ApiError } from '../../src/core/api/client';
import { OcrConfig, normalizeOcrConfig } from './ocrConfig';
import { convertPdfBase64ToImages } from './pdfToImages';

/**
 * Envía el comprobante al proxy server-side `/api/v1/ocr/factura` usando el
 * ID Token de Firebase del usuario autenticado. Soporta Gemini por defecto
 * (con PDF nativo) o cualquier proveedor compatible con OpenAI Vision (Grok,
 * Qwen, Llama, OpenRouter, Ollama local, etc.) convirtiendo PDFs a JPEG en el
 * navegador cuando el proveedor no acepta PDF directamente.
 */
export async function extractFacturaData(
  fileBase64: string,
  mimeType: string,
  ocrConfig?: Partial<OcrConfig>,
  retries = 3
): Promise<any> {
  if (!fileBase64 || !mimeType) {
    throw new Error('Los datos del archivo son obligatorios para analizar la factura.');
  }

  const normalizedConfig = ocrConfig ? normalizeOcrConfig(ocrConfig) : undefined;
  let effectiveBase64 = fileBase64;
  let effectiveMimeType = mimeType;
  let pages: Array<{ fileBase64: string; mimeType: string }> | undefined;

  if (mimeType === 'application/pdf' && normalizedConfig?.provider === 'openai_compatible') {
    pages = await convertPdfBase64ToImages(fileBase64);
    effectiveBase64 = pages[0].fileBase64;
    effectiveMimeType = pages[0].mimeType;
  }

  const payload = normalizedConfig
    ? { fileBase64: effectiveBase64, mimeType: effectiveMimeType, ...(pages ? { pages } : {}), ocrConfig: normalizedConfig }
    : { fileBase64: effectiveBase64, mimeType: effectiveMimeType };

  try {
    const response = await apiFetch<{ data: any }>('/ocr/factura', {
      method: 'POST',
      body: JSON.stringify(payload),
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
          return extractFacturaData(fileBase64, mimeType, ocrConfig, retries - 1);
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
