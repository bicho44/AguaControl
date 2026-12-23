export interface RenderedPdfPage {
  fileBase64: string;
  mimeType: 'image/jpeg';
}

const DEFAULT_MAX_PAGES = 3;
const MAX_DIMENSION_PX = 1800;
const JPEG_QUALITY = 0.85;

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Convierte hasta `maxPages` páginas de un PDF (en base64 sin prefijo data:)
 * a imágenes JPEG en el navegador usando pdfjs-dist en lazy load.
 * Permite que proveedores OpenAI-compatible que solo aceptan imágenes
 * (Groq, Qwen, xAI, Ollama, etc.) puedan leer facturas en PDF.
 */
export async function convertPdfBase64ToImages(
  pdfBase64: string,
  maxPages = DEFAULT_MAX_PAGES
): Promise<RenderedPdfPage[]> {
  const [pdfjsLib, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);

  pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;

  const data = base64ToUint8Array(pdfBase64);
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdfDoc = await loadingTask.promise;

  const pages: RenderedPdfPage[] = [];
  const totalToRender = Math.min(pdfDoc.numPages, maxPages);

  try {
    for (let pageNum = 1; pageNum <= totalToRender; pageNum += 1) {
      const page = await pdfDoc.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const longestSide = Math.max(baseViewport.width, baseViewport.height, 1);
      const targetScale = Math.min(2, MAX_DIMENSION_PX / longestSide);
      const viewport = page.getViewport({ scale: Math.max(1, targetScale) });

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('No se pudo inicializar el canvas para convertir el PDF.');
      }

      // Fondo blanco para evitar transparencias negras en JPEG
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport, canvas }).promise;

      const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
      const base64 = dataUrl.split(',')[1];
      if (base64) {
        pages.push({ fileBase64: base64, mimeType: 'image/jpeg' });
      }

      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();
    }
  } finally {
    await loadingTask.destroy();
  }

  if (pages.length === 0) {
    throw new Error('No se pudo renderizar ninguna página del PDF.');
  }

  return pages;
}
