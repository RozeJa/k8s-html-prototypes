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

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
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
    headers['X-Portal-Request'] = '1';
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
  if (response.status === 401) {
    window.location.assign(LOGIN_PATH);
    // Stránka odchází na přihlášení, chybový stav by jen probliknul.
    return new Promise<never>(() => {});
  }

  const data = await readBody(response);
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

/** Zavolá `POST /auth/logout` a přejde na `logoutUrl`, bez něj na `/auth/login`. */
export async function logout(): Promise<void> {
  const { logoutUrl } = await apiPost<LogoutResponse>('/auth/logout');
  window.location.assign(logoutUrl ?? LOGIN_PATH);
}
