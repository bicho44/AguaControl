import { GoogleGenAI } from '@google/genai';

const FACTURA_PROMPT = `
Analiza esta factura de proveedor de Argentina. Extrae los datos en formato JSON (sin markdown ni texto adicional):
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
const DEFAULT_GEMINI_MODEL = 'gemini-3.1-flash-lite';

interface IncomingOcrConfig {
  provider?: 'gemini' | 'openai_compatible';
  baseUrl?: string;
  model?: string;
  apiKey?: string;
}

function isAllowedBaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function isLocalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  return JSON.parse(candidate);
}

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

interface MediaItem {
  fileBase64: string;
  mimeType: string;
}

const MAX_PAGES = 3;

async function runGeminiOcr(
  items: MediaItem[],
  apiKey: string,
  model: string
): Promise<string> {
  const ai = new GoogleGenAI({ apiKey });
  const result = await ai.models.generateContent({
    model,
    contents: [
      {
        role: 'user',
        parts: [
          ...items.map((item) => ({
            inlineData: { mimeType: item.mimeType, data: item.fileBase64 },
          })),
          { text: FACTURA_PROMPT },
        ],
      },
    ],
    config: {
      responseMimeType: 'application/json',
    },
  });
  return result.text || '';
}

async function runOpenAiCompatibleOcr(
  items: MediaItem[],
  baseUrl: string,
  model: string,
  apiKey?: string
): Promise<string> {
  const endpoint = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const contentParts: Array<Record<string, unknown>> = [
    { type: 'text', text: FACTURA_PROMPT },
    ...items.map((item) => ({
      type: 'image_url',
      image_url: { url: `data:${item.mimeType};base64,${item.fileBase64}` },
    })),
  ];

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'user',
          content: contentParts,
        },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    const err = new Error(
      `Error del proveedor OCR (${response.status}): ${errText.slice(0, 300) || response.statusText}`
    );
    (err as any).status = response.status;
    throw err;
  }

  const payload = await response.json();
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part: any) => (typeof part?.text === 'string' ? part.text : ''))
      .join('\n');
  }
  return '';
}

/**
 * POST /api/v1/ocr/factura
 * Server-side OCR proxy supporting Gemini (default) and any OpenAI-compatible
 * Vision endpoint (Grok/xAI, Qwen, Llama/Groq, OpenRouter, Ollama local, etc.).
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

  const { fileBase64, mimeType, pages, ocrConfig } = (req.body || {}) as {
    fileBase64?: unknown;
    mimeType?: unknown;
    pages?: unknown;
    ocrConfig?: IncomingOcrConfig;
  };

  let mediaItems: MediaItem[];
  if (Array.isArray(pages) && pages.length > 0) {
    if (pages.length > MAX_PAGES) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: `Se permiten hasta ${MAX_PAGES} páginas por comprobante.`,
        },
      });
    }
    const parsedPages: MediaItem[] = [];
    for (const p of pages) {
      if (
        !p ||
        typeof p !== 'object' ||
        typeof (p as any).fileBase64 !== 'string' ||
        !(p as any).fileBase64 ||
        typeof (p as any).mimeType !== 'string' ||
        !ALLOWED_MIME_TYPES.has((p as any).mimeType)
      ) {
        return res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Cada página debe incluir fileBase64 y un mimeType soportado (JPEG, PNG, WEBP o PDF).',
          },
        });
      }
      parsedPages.push({ fileBase64: (p as any).fileBase64, mimeType: (p as any).mimeType });
    }
    mediaItems = parsedPages;
  } else {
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

    mediaItems = [{ fileBase64, mimeType }];
  }

  const totalBase64Length = mediaItems.reduce((sum, item) => sum + item.fileBase64.length, 0);
  if (totalBase64Length > MAX_BASE64_LENGTH) {
    return res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'El archivo supera el tamaño máximo permitido.',
      },
    });
  }

  const provider = ocrConfig?.provider === 'openai_compatible' ? 'openai_compatible' : 'gemini';

  try {
    let text = '';

    if (provider === 'openai_compatible') {
      const baseUrl = String(ocrConfig?.baseUrl || process.env.OCR_BASE_URL || '').trim();
      const model = String(ocrConfig?.model || process.env.OCR_MODEL || '').trim();
      const apiKey = String(ocrConfig?.apiKey || process.env.OCR_API_KEY || '').trim();

      if (!baseUrl || !isAllowedBaseUrl(baseUrl)) {
        return res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'URL base de OCR inválida. Usá https:// o http://localhost.',
          },
        });
      }

      if (!model) {
        return res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Indicá el nombre del modelo OCR en la configuración del plugin.',
          },
        });
      }

      if (!apiKey && !isLocalUrl(baseUrl)) {
        return res.status(503).json({
          error: {
            code: 'CONFIG_MISSING',
            message: 'Falta API Key para el proveedor OCR (configurala en el plugin o en OCR_API_KEY en el servidor).',
          },
        });
      }

      text = await runOpenAiCompatibleOcr(mediaItems, baseUrl, model, apiKey || undefined);
    } else {
      const apiKey = String(ocrConfig?.apiKey || process.env.GEMINI_API_KEY || '').trim();
      const model = String(ocrConfig?.model || process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();

      if (!apiKey) {
        return res.status(503).json({
          error: {
            code: 'CONFIG_MISSING',
            message: 'GEMINI_API_KEY no está configurada en el servidor ni en los ajustes del plugin.',
          },
        });
      }

      text = await runGeminiOcr(mediaItems, apiKey, model);
    }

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
      parsed = extractJsonObject(text);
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
    const status = error?.status === 429 || message.includes('429') ? 429 : 502;
    return res.status(status).json({
      error: {
        code: status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
        message,
      },
    });
  }
}
