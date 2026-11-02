// export interface CurrentUser {
//   id: string; email: string; firstName?: string | null; lastName?: string | null;
//   permissions: string[]; roles: string[];
// }

export interface CurrentUser {
  id: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  middleName?: string | null;
  avatarSmall?: string | null;   // ← добавить
  avatarLarge?: string | null;   // ← добавить
  permissions: string[];
  roles: string[];
}


const ACCESS_TOKEN_KEY = 'pmc_tracker_access_token';
const USER_KEY = 'pmc_tracker_user';
let accessToken: string | null = null;
let currentUser: CurrentUser | null = null;

export function getAccessToken(): string | null {
  if (accessToken) return accessToken;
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
  try { currentUser = JSON.parse(raw) as CurrentUser; return currentUser; } catch { return null; }
}
export function setCurrentUser(user: CurrentUser | null): void {
  currentUser = user;
  if (user) sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  else sessionStorage.removeItem(USER_KEY);
}
export function clearAuth(): void {
  accessToken = null; currentUser = null;
  sessionStorage.removeItem(ACCESS_TOKEN_KEY); sessionStorage.removeItem(USER_KEY);
}
export function isAuthenticated(): boolean { return Boolean(getAccessToken() && getCurrentUser()); }

export async function bootstrapAuth(): Promise<void> {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const urlToken = hash.get('token');
  const urlTheme = hash.get('theme');

  if (urlTheme) {
    document.documentElement.setAttribute('data-bs-theme', urlTheme === 'dark' ? 'dark' : 'light');
    localStorage.setItem('pmc-theme', urlTheme === 'dark' ? 'dark' : 'light');
  }

  if (urlToken) {
    setAccessToken(urlToken);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  const API_BASE = import.meta.env.VITE_API_URL || '/api';
  if (getAccessToken()) {
    try {
      const res = await fetch(`${API_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${getAccessToken()}` }, credentials: 'include',
      });
      if (res.ok) { setCurrentUser(await res.json()); return; }
    } catch { /* ignore */ }
    clearAuth();
  }

    const WEB_URL = import.meta.env.VITE_WEB_URL || 'http://localhost:5173';

  // Защита от бесконечного цикла: если мы уже пытались редиректить, показываем сообщение
  const redirectKey = 'pmc_tracker_redirect_attempted';
  if (sessionStorage.getItem(redirectKey)) {
    console.error('Не удалось авторизоваться. Откройте трекер с токеном (#token=).');
    // Можно показать alert или отрендерить заглушку
    document.body.innerHTML = '<div class="alert alert-danger m-5">Не удалось авторизоваться. Откройте трекер через кнопку в «Меридиане» (нужен #token= в ссылке).</div>';
    return;
  }

  sessionStorage.setItem(redirectKey, '1');
  window.location.href = `${WEB_URL}/login.html?next=${encodeURIComponent(window.location.href)}`;
}
