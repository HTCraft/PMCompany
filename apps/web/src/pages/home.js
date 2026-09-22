import { tryRefresh } from '../lib/api.js';
import { getCurrentUser, isAuthenticated } from '../lib/auth.js';
import { apiGet } from '../lib/api.js';
import { setCurrentUser } from '../lib/auth.js';
import { renderPublicNav } from '../lib/public-nav.js';

(async function init() {
  await renderPublicNav({ active: 'home' });   // или 'forum', 'home'
  // Пробуем восстановить сессию, если есть cookie
  const wasRefreshed = await tryRefresh();
  if (wasRefreshed && !getCurrentUser()) {
    try {
      const me = await apiGet('/auth/me');
      setCurrentUser(me);
    } catch {
      // игнорируем
    }
  }

  renderAuthNav();
  renderQuickStart();
})();

/*
function renderAuthNav() {
  const nav = document.getElementById('auth-nav');
  if (isAuthenticated()) {
    const user = getCurrentUser();
    const displayName =
      [user?.firstName, user?.lastName].filter(Boolean).join(' ') ||
      user?.email;

    nav.innerHTML = `
      <li class="nav-item dropdown">
        <a class="nav-link dropdown-toggle" href="#" role="button"
           data-bs-toggle="dropdown">
          ${escapeHtml(displayName)}
        </a>
        <ul class="dropdown-menu dropdown-menu-end">
          <li><a class="dropdown-item" href="/profile.html">Профиль</a></li>
          <li><hr class="dropdown-divider"></li>
          <li><a class="dropdown-item" href="/login.html" id="home-logout">Выйти</a></li>
        </ul>
      </li>
    `;
  } else {
    nav.innerHTML = `
      <li class="nav-item">
        <a class="nav-link" href="/login.html">Войти</a>
      </li>
      <li class="nav-item">
        <a class="btn btn-primary ms-2" href="/register.html">Регистрация</a>
      </li>
    `;
  }
}
*/
function renderQuickStart() {
  const box = document.getElementById('quick-start');

  if (isAuthenticated()) {
    const user = getCurrentUser();
    box.innerHTML = `
      <p>Вы вошли как <strong>${escapeHtml(user.email)}</strong>.</p>
      <a href="/profile.html" class="btn btn-primary w-100 mb-2">
        <i class="bi bi-person me-1"></i> Перейти в профиль
      </a>
      <p class="text-muted small mb-0">
        Роли: ${(user.roles ?? []).join(', ') || '—'}
      </p>
    `;
  } else {
    box.innerHTML = `
      <p class="text-muted">Войдите или зарегистрируйтесь, чтобы получить
      доступ к форуму, чату и объявлениям.</p>
      <a href="/login.html" class="btn btn-primary w-100 mb-2">Войти</a>
      <a href="/register.html" class="btn btn-outline-secondary w-100">
        Регистрация
      </a>
    `;
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
