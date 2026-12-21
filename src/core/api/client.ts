import { auth } from '../../../firebase/config';

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: unknown;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message);
    this.name = 'ApiError';
    this.status = status;
    this.code = payload.code;
    this.details = payload.details;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'headers'> {
  headers?: Record<string, string>;
  /** Skip attaching the Firebase ID token (e.g. public health checks). */
  skipAuth?: boolean;
}

const API_BASE = '/api/v1';

/**
 * Typed HTTP client for AguaControl serverless API (/api/v1/...).
 * Automatically attaches the authenticated user's Firebase ID Token.
 */
export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { skipAuth = false, headers = {}, ...rest } = options;

  const finalHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...headers,
  };

  if (!skipAuth && auth?.currentUser) {
    const token = await auth.currentUser.getIdToken();
    finalHeaders.Authorization = `Bearer ${token}`;
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const response = await fetch(`${API_BASE}${normalizedPath}`, {
    ...rest,
    headers: finalHeaders,
  });

  if (!response.ok) {
    let errorPayload: ApiErrorPayload = {
      code: `HTTP_${response.status}`,
      message: response.statusText || 'Error en la solicitud al servidor',
    };

    try {
      const body = await response.json();
      if (body?.error?.code && body?.error?.message) {
        errorPayload = body.error;
      } else if (body?.message) {
        errorPayload = { code: errorPayload.code, message: body.message, details: body };
      }
    } catch {
      // Response body was not JSON; keep fallback message
    }

    throw new ApiError(response.status, errorPayload);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
