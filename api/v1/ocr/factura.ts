import { GoogleGenAI } from '@google/genai';

const FACTURA_PROMPT = `
Analiza esta factura de proveedor de Argentina. Extrae los datos en formato JSON:
- tipoComprobante: (A, B, C, M, X o Ticket)
- puntoVenta: número entero
- numeroComprobante: número entero
- fechaEmision: YYYY-MM-DD
- subtotalNeto: valor numérico
- importeIva: valor numérico
- alicuotasIva: [{ "alicuota": number, "importe": number }]
- otrosImpuestos: [{ "nombre": string, "monto": number }]
- percepciones: valor numérico
- total: valor numérico
- proveedorNombre: razón social del emisor
- proveedorCuit: CUIT del emisor
- proveedorEmail: email del emisor (si existe)
- proveedorTelefono: teléfono del emisor (si existe)
- proveedorDireccion: dirección del emisor (si existe)
- proveedorIIBB: número de Ingresos Brutos (si existe)
- observacionesMarkdown: descripción concisa en Markdown de los ítems principales
`;

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

// ~7.5 MB binary payload expressed in base64 characters
const MAX_BASE64_LENGTH = 10 * 1024 * 1024;

async function verifyFirebaseIdToken(idToken: string, firebaseWebApiKey: string): Promise<boolean> {
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebApiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!response.ok) return false;
  const payload = await response.json();
  return Array.isArray(payload?.users) && payload.users.length > 0 && !payload.users[0].disabled;
}

/**
 * POST /api/v1/ocr/factura
 * Server-side Gemini OCR proxy so GEMINI_API_KEY is never exposed in the client bundle.
 */
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({
      error: {
        code: 'METHOD_NOT_ALLOWED',
        message: 'Solo se permite POST en este endpoint.',
      },
    });
  }

  const authHeader = req.headers?.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Se requiere token de autenticación Bearer.',
      },
    });
  }

  const firebaseWebApiKey = process.env.FIREBASE_WEB_API_KEY || process.env.VITE_FIREBASE_API_KEY;
  if (!firebaseWebApiKey) {
    return res.status(503).json({
      error: {
        code: 'CONFIG_MISSING',
        message: 'FIREBASE_WEB_API_KEY no está configurada en el servidor para validar la sesión.',
      },
    });
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    return res.status(401).json({
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Token de autenticación vacío.',
      },
    });
  }

  try {
    const valid = await verifyFirebaseIdToken(idToken, firebaseWebApiKey);
    if (!valid) {
      return res.status(401).json({
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Token de autenticación inválido o expirado.',
        },
      });
    }
  } catch {
    return res.status(503).json({
      error: {
        code: 'AUTH_SERVICE_ERROR',
        message: 'No se pudo verificar la sesión con Firebase Auth.',
      },
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: {
        code: 'CONFIG_MISSING',
        message: 'GEMINI_API_KEY no está configurada en el servidor.',
      },
    });
  }

  const { fileBase64, mimeType } = req.body || {};
  if (typeof fileBase64 !== 'string' || !fileBase64 || typeof mimeType !== 'string' || !mimeType) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Los campos fileBase64 y mimeType son obligatorios.',
      },
    });
  }

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Tipo de archivo no soportado. Permitidos: JPEG, PNG, WEBP o PDF.',
      },
    });
  }

  if (fileBase64.length > MAX_BASE64_LENGTH) {
    return res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'El archivo supera el tamaño máximo permitido.',
      },
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const result = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType, data: fileBase64 } },
            { text: FACTURA_PROMPT },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
      },
    });

    const text = result.text;
    if (!text) {
      return res.status(502).json({
        error: {
          code: 'UPSTREAM_ERROR',
          message: 'El servicio de OCR no devolvió texto.',
        },
      });
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text.trim());
    } catch {
      return res.status(502).json({
        error: {
          code: 'UPSTREAM_ERROR',
          message: 'El servicio de OCR devolvió una respuesta inválida.',
        },
      });
    }

    return res.status(200).json({ data: parsed });
  } catch (error: any) {
    const message = error?.message || 'No se pudo analizar la factura.';
    const status = message.includes('429') ? 429 : 502;
    return res.status(status).json({
      error: {
        code: status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
        message,
      },
    });
  }
}
