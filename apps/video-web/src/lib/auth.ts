export interface CurrentUser {
  id: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  middleName?: string | null;
  avatarSmall?: string | null;
  avatarLarge?: string | null;
  permissions: string[];
  roles: string[];
}

const ACCESS_TOKEN_KEY = 'pmc_video_access_token';
const USER_KEY = 'pmc_video_user';

let accessToken: string | null = null;
let currentUser: CurrentUser | null = null;

export function getAccessToken(): string | null {
  if (accessToken) return accessToken;
  // Переживаем перезагрузку вкладки, не теряя токен
  accessToken = sessionStorage.getItem(ACCESS_TOKEN_KEY);
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
  if (token) sessionStorage.setItem(ACCESS_TOKEN_KEY, token);
  else sessionStorage.removeItem(ACCESS_TOKEN_KEY);
}

export function getCurrentUser(): CurrentUser | null {
  if (currentUser) return currentUser;
  const raw = sessionStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    currentUser = JSON.parse(raw) as CurrentUser;
    return currentUser;
  } catch {
    return null;
  }
}

export function setCurrentUser(user: CurrentUser | null): void {
  currentUser = user;
  if (user) sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  else sessionStorage.removeItem(USER_KEY);
}

export function clearAuth(): void {
  accessToken = null;
  currentUser = null;
  sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
}

export function isAuthenticated(): boolean {
  return Boolean(getAccessToken() && getCurrentUser());
}

export function hasPermission(p: string): boolean {
  return getCurrentUser()?.permissions?.includes(p) ?? false;
}

/**
 * Асинхронная инициализация auth:
 *  1. Принимает #token= и #theme= из URL (редирект из «Меридиана»).
 *  2. Чистит URL через history.replaceState (токен не остаётся в истории).
 *  3. Если токена нет — пробует refresh через cookie.
 *  4. Если refresh удался — грузит /api/auth/me.
 *  5. Если ничего не удалось — редирект на логин «Меридиана».
 */
export async function bootstrapAuth(): Promise<void> {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const urlToken = hash.get('token');
  const urlTheme = hash.get('theme');

  if (urlTheme) {
    // Применяем тему из «Меридиана» до рендера
    const html = document.documentElement;
    html.setAttribute('data-bs-theme', urlTheme === 'dark' ? 'dark' : 'light');
    localStorage.setItem('pmc-theme', urlTheme === 'dark' ? 'dark' : 'light');
  }

  if (urlToken) {
    setAccessToken(urlToken);
    // Чистим hash, чтобы токен не остался в истории/закладках
    window.history.replaceState(
      null,
      '',
      window.location.pathname + window.location.search,
    );
  }

  // Проверим токен — /api/auth/me
  if (getAccessToken()) {
    try {
      const me = await fetchMe();
      setCurrentUser(me);
      return;
    } catch {
      // токен протух/битый — пробуем refresh ниже
      clearAuth();
    }
  }

  // Fallback: refresh через cookie
  const { tryRefresh } = await import('./api');
  const refreshed = await tryRefresh();
  if (refreshed) {
    try {
      const me = await fetchMe();
      setCurrentUser(me);
      return;
    } catch {
      clearAuth();
    }
  }

  // Не авторизованы — на логин «Меридиана»
  const WEB_URL = import.meta.env.VITE_WEB_URL || 'http://localhost:5173';
  const next = encodeURIComponent(window.location.href);
  window.location.href = `${WEB_URL}/login.html?next=${next}`;
}

async function fetchMe(): Promise<CurrentUser> {
  const API_BASE = import.meta.env.VITE_API_URL || '/api';
  const token = getAccessToken();
  const res = await fetch(`${API_BASE}/auth/me`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: 'include',
  });
  if (!res.ok) throw new Error('me failed');
  return res.json();
}