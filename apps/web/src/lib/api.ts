'use client';

/**
 * Lightweight API client. Admin auth uses a bearer access token kept in memory
 * (mirrored to localStorage for reloads); the httpOnly refresh cookie is used
 * to transparently renew the access token on 401.
 */
const TOKEN_KEY = 'gr_access_token';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (typeof window === 'undefined') return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  body: any;
  constructor(status: number, body: any) {
    super(body?.message || `Request failed (${status})`);
    this.status = status;
    this.body = body;
  }
}

async function raw(path: string, options: RequestInit = {}, auth = true): Promise<Response> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  const token = getToken();
  if (auth && token) headers.set('Authorization', `Bearer ${token}`);
  return fetch(`/api${path}`, { ...options, headers, credentials: 'include' });
}

let refreshing: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      const res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
      if (!res.ok) return false;
      const data = await res.json();
      setToken(data.accessToken);
      return true;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

export async function api<T = any>(path: string, options: RequestInit = {}, auth = true): Promise<T> {
  let res = await raw(path, options, auth);
  if (res.status === 401 && auth) {
    const ok = await tryRefresh();
    if (ok) res = await raw(path, options, auth);
  }
  const isJson = res.headers.get('content-type')?.includes('application/json');
  const body = isJson ? await res.json() : await res.text();
  if (!res.ok) throw new ApiError(res.status, body);
  return body as T;
}

export const apiRaw = raw;
