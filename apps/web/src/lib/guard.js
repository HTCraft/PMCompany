import { getAccessToken, getCurrentUser, setCurrentUser } from './auth.js';
import { tryRefresh, apiGet } from './api.js';

/**
 * Загружает пользователя при старте защищённой страницы.
 * Сначала пробует refresh по cookie — если работает,
 * значит сессия жива, и мы получаем свежий access-токен.
 */
export async function requireAuth() {
  // Если в памяти уже есть токен и пользователь — используем
  if (getAccessToken() && getCurrentUser()) {
    return getCurrentUser();
  }

  // Иначе пробуем refresh через HttpOnly cookie
  const refreshed = await tryRefresh();
  if (!refreshed) {
    const next = encodeURIComponent(window.location.pathname);
    window.location.href = `/login.html?next=${next}`;
    throw new Error('Не аутентифицирован');
  }

  // Подтягиваем профиль
  const me = await apiGet('/auth/me');
  setCurrentUser(me);
  return me;
}

/**
 * Проверка конкретного права. Если нет — редирект или скрытие.
 */
export async function requirePermission(permission) {
  const user = await requireAuth();
  if (!user.permissions?.includes(permission)) {
    window.location.href = '/403.html';
    throw new Error('Нет прав');
  }
  return user;
}