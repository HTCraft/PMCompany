import { apiGet, tryRefresh } from '../lib/api.js';
import { getCurrentUser, isAuthenticated, setCurrentUser } from '../lib/auth.js';
import { renderPublicNav } from '../lib/public-nav.js';

(async function init() {
  await renderPublicNav({ active: 'forum' });   // или 'forum', 'home'
  // Пробуем восстановить сессию, если есть cookie
  const refreshed = await tryRefresh();
  if (refreshed && !getCurrentUser()) {
    try {
      const me = await apiGet('/auth/me');
      setCurrentUser(me);
    } catch {
      // игнорируем
    }
  }

  renderAuthNav();
  await loadCategories();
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
          <li><a class="dropdown-item" href="/admin/pages.html">Админка</a></li>
          <li><hr class="dropdown-divider"></li>
          <li><a class="dropdown-item" href="/login.html">Выйти</a></li>
        </ul>
      </li>
    `;
  } else {
    nav.innerHTML = `
      <li class="nav-item"><a class="nav-link" href="/login.html">Войти</a></li>
      <li class="nav-item">
        <a class="btn btn-primary ms-2" href="/register.html">Регистрация</a>
      </li>
    `;
  }
}
*/

async function loadCategories() {
  const container = document.getElementById('categories-container');

  try {
    const categories = await apiGet('/forum/categories');

    if (!categories.length) {
      container.innerHTML = `
        <div class="alert alert-info">
          Категории форума ещё не созданы.
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="list-group list-group-flush shadow-sm rounded">
        ${categories.map(renderCategoryRow).join('')}
      </div>
    `;
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger">${escapeHtml(e.message)}</div>
    `;
  }
}

function renderCategoryRow(category) {
  const topicsCount = category._count?.topics ?? 0;

  return `
    <a href="/forum-category.html?slug=${encodeURIComponent(category.slug)}"
       class="list-group-item list-group-item-action d-flex align-items-center py-3">
      <div class="me-3 text-primary fs-3">
        <i class="bi bi-chat-square-text"></i>
      </div>
      <div class="flex-grow-1">
        <h5 class="mb-1">${escapeHtml(category.title)}</h5>
        ${
          category.description
            ? `<p class="mb-0 text-muted small">${escapeHtml(category.description)}</p>`
            : ''
        }
      </div>
      <div class="text-muted small text-end ms-3">
        <div><strong>${topicsCount}</strong> тем</div>
      </div>
    </a>
  `;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
