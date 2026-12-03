import {
  getAccessToken,
  setAccessToken,
  setCurrentUser,
  clearAuth,
} from './auth.js';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

let refreshPromise = null;

/**
 * Обёртка над fetch с автоматическим добавлением access-токена
 * и авто-refresh при 401.
 */
export async function apiFetch(path, options = {}) {
  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;

  const headers = {
    ...(options.headers || {}),
  };

  // Если тело — не FormData, ставим JSON
  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const token = getAccessToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include', // для refresh-cookie
  });

  // Если 401 — пробуем refresh один раз
  if (response.status === 401 && token) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      // повторяем исходный запрос с новым токеном
      const newToken = getAccessToken();
      headers['Authorization'] = `Bearer ${newToken}`;
      response = await fetch(url, {
        ...options,
        headers,
        credentials: 'include',
      });
    } else {
      clearAuth();
      redirectToLogin();
      throw new Error('Сессия истекла');
    }
  }

  return response;
}

/**
 * Refresh-токен в HttpOnly cookie. Ротация на сервере.
 * Если несколько запросов одновременно получили 401 —
 * refresh выполняется только один раз.
 */
export async function tryRefresh() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });

      if (!res.ok) return false;

      const data = await res.json();
      setAccessToken(data.accessToken);
      setCurrentUser(data.user);
      return true;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

/**
 * JSON-хелперы для типовых операций.
 */
export async function apiGet(path) {
  const res = await apiFetch(path, { method: 'GET' });
  return parseResponse(res);
}

export async function apiPost(path, body) {
  const res = await apiFetch(path, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return parseResponse(res);
}

export async function apiPatch(path, body) {
  const res = await apiFetch(path, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  return parseResponse(res);
}

export async function apiDelete(path) {
  const res = await apiFetch(path, { method: 'DELETE' });
  return parseResponse(res);
}

async function parseResponse(res) {
  if (res.status === 204) return null;

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;

  if (!res.ok) {
    const message = data?.message || `Ошибка ${res.status}`;
    const err = new Error(Array.isArray(message) ? message.join(', ') : message);
    err.status = res.status;
    err.code = data?.code; // например, EMAIL_NOT_VERIFIED
    err.data = data;
    throw err;
  }

  return data;
}

function redirectToLogin() {
  const current = window.location.pathname;
  if (current.endsWith('/login.html')) return;
  window.location.href = `/login.html?next=${encodeURIComponent(current)}`;
}
