import { apiGet, tryRefresh } from '../lib/api.js';
import { getCurrentUser, isAuthenticated, hasPermission, setCurrentUser } from '../lib/auth.js';
import { renderPublicNav } from '../lib/public-nav.js';

const state = {
  categorySlug: null,
  page: 1,
  limit: 20,
  search: '',
  total: 0,
};

(async function init() {
  await renderPublicNav({ active: 'forum-category' });   // или 'forum', 'home'
  const params = new URLSearchParams(window.location.search);
  state.categorySlug = params.get('slug');

  if (!state.categorySlug) {
    showFatal('Не указана категория');
    return;
  }

  /*
  // Восстанавливаем сессию, если есть cookie
  const refreshed = await tryRefresh();
  if (refreshed && !getCurrentUser()) {
    try {
      const me = await apiGet('/auth/me');
      setCurrentUser(me);
    } catch {
      // игнорируем
    }
  }
*/
 // renderAuthNav();
  bindSearch();
  updateNewTopicButton();

  await loadTopics();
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

function bindSearch() {
  const searchInput = document.getElementById('search-input');
  let timer;

  searchInput.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.search = searchInput.value.trim();
      state.page = 1;
      loadTopics();
    }, 300);
  });
}

function updateNewTopicButton() {
  const btn = document.getElementById('new-topic-btn');
  if (!isAuthenticated() || !hasPermission('forum.topic.create')) {
    btn.style.display = 'none';
    return;
  }
  btn.style.display = 'inline-block';
  btn.addEventListener('click', () => {
    window.location.href = `/forum-new-topic.html?category=${encodeURIComponent(state.categorySlug)}`;
  });
}

async function loadTopics() {
  const container = document.getElementById('topics-container');
  container.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border" role="status"></div>
    </div>
  `;

  const params = new URLSearchParams({
    page: state.page,
    limit: state.limit,
  });
  if (state.search) params.set('search', state.search);

  try {
    const data = await apiGet(
      `/forum/categories/${encodeURIComponent(state.categorySlug)}/topics?${params}`,
    );

    // Обновляем заголовок и breadcrumbs
    document.title = `${data.category.title} — Форум`;
    document.getElementById('category-title').textContent = data.category.title;
    document.getElementById('category-description').textContent =
      data.category.description ?? '';
    document.getElementById('breadcrumb-category').textContent = data.category.title;

    renderTopics(data);
    renderPagination(data);
  } catch (e) {
    if (e.message?.includes('404') || e.message?.includes('не найдена')) {
      showFatal('Категория не найдена');
    } else {
      container.innerHTML = `
        <div class="alert alert-danger m-3">${escapeHtml(e.message)}</div>
      `;
    }
  }
}

function renderTopics(data) {
  const container = document.getElementById('topics-container');

  if (!data.items.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-5">
        <i class="bi bi-chat-square fs-1"></i>
        <p class="mt-2">В этой категории пока нет тем</p>
        ${
          isAuthenticated() && hasPermission('forum.topic.create')
            ? `<p class="small">Станьте первым — создайте тему.</p>`
            : ''
        }
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="list-group list-group-flush">
      ${data.items.map(renderTopicRow).join('')}
    </div>
  `;
}

function renderTopicRow(topic) {
  const authorName = formatUserName(topic.author);
  const lastPostAuthorName = formatUserName(topic.lastPostAuthor);
  const lastPostAt = formatRelativeTime(topic.lastPostAt ?? topic.createdAt);

  return `
    <a href="/forum-topic.html?slug=${encodeURIComponent(topic.slug)}"
       class="list-group-item list-group-item-action py-3">
      <div class="d-flex align-items-center">
        <div class="me-3 text-center" style="min-width: 60px;">
          <div class="text-primary fs-4">
            <i class="bi ${topic.isPinned ? 'bi-pin-angle-fill' : 'bi-chat-text'}"></i>
          </div>
          <div class="small text-muted">${topic.postsCount}</div>
        </div>
        <div class="flex-grow-1">
          <h5 class="mb-1">
            ${topic.isPinned ? '<span class="badge text-bg-warning me-1">Закреплено</span>' : ''}
            ${topic.isLocked ? '<span class="badge text-bg-secondary me-1">Закрыто</span>' : ''}
            ${escapeHtml(topic.title)}
          </h5>
          <div class="text-muted small">
            Автор: <strong>${escapeHtml(authorName)}</strong> · ${formatDate(topic.createdAt)}
          </div>
        </div>
        <div class="text-muted small text-end ms-3" style="min-width: 140px;">
          ${lastPostAuthorName ? `<div>Последний: <strong>${escapeHtml(lastPostAuthorName)}</strong></div>` : ''}
          <div>${lastPostAt}</div>
        </div>
      </div>
    </a>
  `;
}

function renderPagination(data) {
  const container = document.getElementById('pagination-container');
  if (data.pages <= 1) {
    container.innerHTML = `
      <div class="text-muted small">Всего тем: ${data.total}</div>
    `;
    return;
  }

  const prevDisabled = data.page <= 1 ? 'disabled' : '';
  const nextDisabled = data.page >= data.pages ? 'disabled' : '';

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center">
      <div class="text-muted small">
        Всего: ${data.total}, страница ${data.page} из ${data.pages}
      </div>
      <ul class="pagination pagination-sm mb-0">
        <li class="page-item ${prevDisabled}">
          <button class="page-link" data-page="${data.page - 1}">Назад</button>
        </li>
        <li class="page-item ${nextDisabled}">
          <button class="page-link" data-page="${data.page + 1}">Вперёд</button>
        </li>
      </ul>
    </div>
  `;

  container.querySelectorAll('[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.page = parseInt(btn.dataset.page, 10);
      loadTopics();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

function showFatal(message) {
  document.querySelector('main').innerHTML = `
    <div class="text-center py-5">
      <h1 class="display-4 text-muted">Ошибка</h1>
      <p class="lead">${escapeHtml(message)}</p>
      <a href="/forum.html" class="btn btn-primary">К списку категорий</a>
    </div>
  `;
}

function formatUserName(user) {
  if (!user) return null;
  return (
    [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email
  );
}

function formatDate(value) {
  if (!value) return '';
  const d = new Date(value);
  return d.toLocaleDateString('ru-RU', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

function formatRelativeTime(value) {
  if (!value) return '';
  const d = new Date(value);
  const now = new Date();
  const diffMs = now - d;
  const diffMin = Math.floor(diffMs / 60000);

  if (diffMin < 1) return 'только что';
  if (diffMin < 60) return `${diffMin} мин. назад`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} ч. назад`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} дн. назад`;

  return d.toLocaleDateString('ru-RU', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
