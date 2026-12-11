const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function readCsrfCookie(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(/(?:^|;\s*)most_dcbt_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

let memoryCsrfToken = '';

export function setMemoryCsrfToken(token: string): void {
  memoryCsrfToken = token;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers);

  if (!(options.body instanceof FormData) && !headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = readCsrfCookie() || memoryCsrfToken;
    if (csrf) {
      headers.set('X-CSRF-Token', csrf);
    }
    headers.set('X-Requested-With', 'XMLHttpRequest');
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    method,
    headers,
    credentials: 'include'
  });

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    if (!response.ok) {
      throw new ApiError(response.status, 'HTTP_ERROR', `Request failed (${response.status})`);
    }
    return undefined as T;
  }

  const payload = (await response.json()) as {
    success: boolean;
    data?: T;
    error?: { code: string; message: string; details?: unknown };
  };

  if (!response.ok || !payload.success) {
    let message = payload.error?.message ?? 'An unexpected error occurred';
    if (Array.isArray(payload.error?.details) && payload.error.details.length > 0) {
      const formatted = (payload.error.details as Array<{ path?: string; message?: string }>)
        .map((d) => (d.path ? `${d.path}: ${d.message ?? ''}` : d.message ?? ''))
        .filter(Boolean)
        .join('; ');
      if (formatted) {
        message = `${message}: ${formatted}`;
      }
    }
    throw new ApiError(
      response.status,
      payload.error?.code ?? 'REQUEST_FAILED',
      message,
      payload.error?.details
    );
  }

  return payload.data as T;
}

export function getApiBaseUrl(): string {
  return API_BASE;
}
