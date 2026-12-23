export type OcrProvider = 'gemini' | 'openai_compatible';

export interface OcrConfig {
  provider: OcrProvider;
  baseUrl?: string;
  model?: string;
  apiKey?: string;
}

export interface OcrPreset {
  id: string;
  label: string;
  provider: OcrProvider;
  baseUrl: string;
  model: string;
  hint: string;
}

export const OCR_PRESETS: OcrPreset[] = [
  {
    id: 'gemini',
    label: 'Google Gemini (por defecto)',
    provider: 'gemini',
    baseUrl: '',
    model: 'gemini-3.1-flash-lite',
    hint: 'Usa GEMINI_API_KEY del servidor si dejás la clave vacía.',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (Qwen / Llama / Grok)',
    provider: 'openai_compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'qwen/qwen2.5-vl-72b-instruct',
    hint: 'Un solo endpoint compatible para elegir modelos económicos o gratuitos con visión.',
  },
  {
    id: 'groq',
    label: 'Groq (Llama Vision)',
    provider: 'openai_compatible',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'meta-llama/llama-4-scout-17b-16e-instruct',
    hint: 'Muy rápido y bajo costo con modelos Llama multimodales.',
  },
  {
    id: 'xai',
    label: 'xAI (Grok Vision)',
    provider: 'openai_compatible',
    baseUrl: 'https://api.x.ai/v1',
    model: 'grok-2-vision-1212',
    hint: 'Endpoint oficial compatible con OpenAI de xAI.',
  },
  {
    id: 'dashscope',
    label: 'Qwen (DashScope)',
    provider: 'openai_compatible',
    baseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-vl-max',
    hint: 'API compatible con OpenAI para modelos Qwen-VL.',
  },
  {
    id: 'ollama',
    label: 'Ollama / Servidor Local',
    provider: 'openai_compatible',
    baseUrl: 'http://localhost:11434/v1',
    model: 'llama3.2-vision',
    hint: 'Sin API key requerida. Funciona cuando el servidor API corre en la misma red local.',
  },
  {
    id: 'custom',
    label: 'Endpoint personalizado (OpenAI-compatible)',
    provider: 'openai_compatible',
    baseUrl: '',
    model: '',
    hint: 'Cualquier API que implemente /chat/completions con soporte de imágenes.',
  },
];

export const DEFAULT_OCR_CONFIG: OcrConfig = {
  provider: 'gemini',
  baseUrl: '',
  model: 'gemini-3.1-flash-lite',
  apiKey: '',
};

export function normalizeOcrConfig(raw: unknown): OcrConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_OCR_CONFIG };
  const candidate = raw as Partial<OcrConfig>;
  const provider: OcrProvider = candidate.provider === 'openai_compatible' ? 'openai_compatible' : 'gemini';
  return {
    provider,
    baseUrl: typeof candidate.baseUrl === 'string' ? candidate.baseUrl.trim() : '',
    model: typeof candidate.model === 'string' ? candidate.model.trim() : '',
    apiKey: typeof candidate.apiKey === 'string' ? candidate.apiKey.trim() : '',
  };
}
