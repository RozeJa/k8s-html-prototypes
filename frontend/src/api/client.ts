import type { LogoutResponse } from './types';

export class ApiError extends Error {
  readonly status: number;
  /** Tělo chybové odpovědi, např. `{ message }` nebo `{ errors }` u 422. */
  readonly body: unknown;

  constructor(status: number, body: unknown, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

const LOGIN_PATH = '/auth/login';

const PORTAL_HEADER = 'X-Portal-Request';

function parseBody(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Po přihlášení se backend vrátí na `returnTo`, přijme jen relativní cestu portálu. */
function loginUrl(): string {
  const { pathname, search } = window.location;
  const returnTo = pathname + search;
  return returnTo === '/' ? LOGIN_PATH : `${LOGIN_PATH}?returnTo=${encodeURIComponent(returnTo)}`;
}

function redirectToLogin(): Promise<never> {
  window.location.assign(loginUrl());
  // Stránka odchází na přihlášení, chybový stav by jen probliknul.
  return new Promise<never>(() => {});
}

function messageOf(body: unknown, status: number): string {
  if (body && typeof body === 'object' && 'message' in body && typeof body.message === 'string') {
    return body.message;
  }
  return `Požadavek selhal (HTTP ${status}).`;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  let payload: BodyInit | undefined;
  if (method !== 'GET') {
    // Backend bez této hlavičky měnící požadavek odmítne (ochrana proti CSRF).
    headers[PORTAL_HEADER] = '1';
    if (body instanceof FormData) {
      payload = body;
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
  }

  const response = await fetch(path, {
    method,
    headers,
    body: payload,
    credentials: 'same-origin',
  });
  if (response.status === 401) return redirectToLogin();

  const data = parseBody(await response.text());
  if (!response.ok) throw new ApiError(response.status, data, messageOf(data, response.status));
  return data as T;
}

export function apiGet<T>(path: string): Promise<T> {
  return request<T>('GET', path);
}

/** Hláška pro uživatele: z backendu tak, jak přišla, jinak obecná o výpadku spojení. */
export function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Server je nedostupný.';
}

/** `body` jako FormData jde jako multipart, cokoli jiného jako JSON. */
export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return request<T>('POST', path, body);
}

export function apiDelete<T>(path: string, body?: unknown): Promise<T> {
  return request<T>('DELETE', path, body);
}

export interface UploadProgress {
  loaded: number;
  total: number;
}

/**
 * Multipart POST přes XMLHttpRequest, protože `fetch` průběh odesílání nehlásí.
 * Chování při chybách stejné jako u `apiPost`.
 */
export function apiUpload<T>(
  path: string,
  form: FormData,
  onProgress?: (progress: UploadProgress) => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', path);
    xhr.setRequestHeader(PORTAL_HEADER, '1');
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.({ loaded: event.loaded, total: event.total });
    };
    xhr.onload = () => {
      if (xhr.status === 401) {
        // Promise se nesplní, stejně jako u fetch.
        void redirectToLogin();
        return;
      }
      const data = parseBody(xhr.responseText);
      if (xhr.status >= 200 && xhr.status < 300) resolve(data as T);
      else reject(new ApiError(xhr.status, data, messageOf(data, xhr.status)));
    };
    // Jako odmítnutý fetch: errorText() z toho udělá „Server je nedostupný.“
    xhr.onerror = () => reject(new TypeError('Network request failed'));
    xhr.send(form);
  });
}

/** Zavolá `POST /auth/logout` a přejde na `logoutUrl`, bez něj na `/auth/login`. */
export async function logout(): Promise<void> {
  const { logoutUrl } = await apiPost<LogoutResponse>('/auth/logout');
  window.location.assign(logoutUrl ?? LOGIN_PATH);
}
