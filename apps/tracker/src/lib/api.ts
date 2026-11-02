import { getAccessToken, clearAuth } from './auth';

const API_BASE = import.meta.env.VITE_API_URL || '/api';
const WEB_URL = import.meta.env.VITE_WEB_URL || 'http://localhost:5173';
let refreshPromise: Promise<boolean> | null = null;

export async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
  const headers: Record<string, string> = { ...((options.headers as Record<string, string>) || {}) };
  if (options.body && !(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const token = getAccessToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  let response = await fetch(url, { ...options, headers, credentials: 'include' });
  
  if (response.status === 401 && token) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      headers['Authorization'] = `Bearer ${getAccessToken()}`;
      response = await fetch(url, { ...options, headers, credentials: 'include' });
    } else {
      clearAuth();
      window.location.href = `${WEB_URL}/login.html?next=${encodeURIComponent(window.location.href)}`;
      throw new Error('Сессия истекла');
    }
  }
  return response;
}

export async function tryRefresh(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, { method: 'POST', credentials: 'include' });
      if (!res.ok) return false;
      const data = await res.json();
      setAccessToken(data.accessToken);
      return true;
    } catch { return false; } finally { refreshPromise = null; }
  })();
  return refreshPromise;
}

import { setAccessToken } from './auth'; // для tryRefresh

export async function apiGet<T>(path: string): Promise<T> {
  const res = await apiFetch(path); return res.json();
}
export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const res = await apiFetch(path, { method: 'POST', body: JSON.stringify(body) }); return res.json();
}
export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  const res = await apiFetch(path, { method: 'PATCH', body: JSON.stringify(body) }); return res.json();
}