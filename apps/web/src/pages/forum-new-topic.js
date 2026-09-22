import { apiGet, apiPost, tryRefresh } from '../lib/api.js';
import {
  getCurrentUser,
  isAuthenticated,
  hasPermission,
  setCurrentUser,
} from '../lib/auth.js';
import { renderMarkdown } from '../lib/markdown.js';
import { toast, withLoading } from '../lib/ui.js';
import { renderPublicNav } from '../lib/public-nav.js';

const state = {
  categorySlug: null,
  category: null,
};

(async function init() {
  await renderPublicNav({ active: 'forum-new-topic' });   // или 'forum', 'home'
  const params = new URLSearchParams(window.location.search);
  state.categorySlug = params.get('category');

  if (!state.categorySlug) {
    showFatal('Не указана категория');
    return;
  }

  /*
  // Восстанавливаем сессию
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
  //renderAuthNav();

  // Проверка прав
  if (!isAuthenticated()) {
    showFatal('Войдите, чтобы создавать темы', true);
    return;
  }

  if (!hasPermission('forum.topic.create')) {
    showFatal('У вас нет прав для создания тем', true);
    return;
  }

  // Загружаем информацию о категории
  try {
    state.category = await apiGet(
      `/forum/categories/${encodeURIComponent(state.categorySlug)}`,
    );
  } catch (e) {
    showFatal('Категория не найдена');
    return;
  }

  renderBreadcrumbs();
  bindForm();
  bindPreviewToggle();
})();

/*
function renderAuthNav() {
  const nav = document.getElementById('auth-nav');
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
}
*/
function renderBreadcrumbs() {
  const el = document.getElementById('breadcrumb-category');
  el.textContent = state.category.title;
  el.href = `/forum-category.html?slug=${encodeURIComponent(state.category.slug)}`;

  const cancel = document.getElementById('cancel-link');
  cancel.href = el.href;
}

function bindForm() {
  const form = document.getElementById('topic-form');
  const btn = document.getElementById('create-btn');

  form.addEventListener(
    'submit',
    withLoading(btn, async (e) => {
      e.preventDefault();

      const title = document.getElementById('title').value.trim();
      const content = document.getElementById('content').value.trim();

      if (!title) {
        toast('Введите заголовок темы', 'error');
        return;
      }

      if (!content) {
        toast('Введите первое сообщение', 'error');
        return;
      }

      try {
        const topic = await apiPost(
          `/forum/categories/${encodeURIComponent(state.categorySlug)}/topics`,
          { title, content },
        );

        toast('Тема создана', 'success');
        window.location.href = `/forum-topic.html?slug=${encodeURIComponent(topic.slug)}`;
      } catch (err) {
        toast(err.message || 'Не удалось создать тему', 'error');
      }
    }),
  );
}

function bindPreviewToggle() {
  const tabs = document.querySelectorAll('#editor-tabs [data-tab]');
  const editTab = document.getElementById('tab-edit');
  const previewTab = document.getElementById('tab-preview');
  const contentInput = document.getElementById('content');
  const previewContent = document.getElementById('preview-content');

  tabs.forEach((tab) => {
    tab.addEventListener('click', (e) => {
      e.preventDefault();

      tabs.forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');

      if (tab.dataset.tab === 'edit') {
        editTab.classList.remove('d-none');
        previewTab.classList.add('d-none');
      } else {
        editTab.classList.add('d-none');
        previewTab.classList.remove('d-none');
        previewContent.innerHTML = renderMarkdown(contentInput.value);
      }
    });
  });
}

function showFatal(message, showLoginLink = false) {
  document.querySelector('main').innerHTML = `
    <div class="text-center py-5">
      <h1 class="display-4 text-muted">Стоп</h1>
      <p class="lead">${escapeHtml(message)}</p>
      ${
        showLoginLink
          ? `
        <a href="/login.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}"
           class="btn btn-primary me-2">Войти</a>
        <a href="/forum.html" class="btn btn-outline-secondary">К форуму</a>
      `
          : `<a href="/forum.html" class="btn btn-primary">К форуму</a>`
      }
    </div>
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
