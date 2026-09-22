import {
  apiGet,
  apiPost,
  apiPatch,
  apiDelete,
  tryRefresh,
} from '../lib/api.js';
import {
  getCurrentUser,
  isAuthenticated,
  hasPermission,
  setCurrentUser,
} from '../lib/auth.js';
import { renderMarkdown } from '../lib/markdown.js';
import { toast, withLoading } from '../lib/ui.js';
import { initDropdowns } from '../lib/dropdown-init.js';
import { confirmDialog } from '../lib/confirm.js';
import { promptDialog } from '../lib/prompt.js';
import { renderPublicNav } from '../lib/public-nav.js';

const state = {
  slug: null,
  topic: null,
  posts: [],
  page: 1,
  limit: 20,
  pages: 1,
  total: 0,
  editingPostId: null,
};

(async function init() {
  await renderPublicNav({ active: 'forum-topic' });   // или 'forum', 'home'
  const params = new URLSearchParams(window.location.search);
  state.slug = params.get('slug');

  if (!state.slug) {
    showFatal('Не указана тема');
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
  await loadTopic();
})();

// ============================================================
// Навигация
// ============================================================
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
// ============================================================
// Загрузка темы
// ============================================================

async function loadTopic() {
  try {
    state.topic = await apiGet(`/forum/topics/${encodeURIComponent(state.slug)}`);
    document.title = `${state.topic.title} — Форум`;
    renderBreadcrumbs();
    renderTopicHeader();
    await loadPosts();
  } catch (e) {
    if (e.message?.includes('404') || e.message?.includes('не найдена')) {
      showFatal('Тема не найдена');
    } else {
      showFatal(e.message);
    }
  }
}

function renderBreadcrumbs() {
  const ol = document.getElementById('breadcrumbs');
  ol.innerHTML = `
    <li class="breadcrumb-item"><a href="/forum.html">Форум</a></li>
    <li class="breadcrumb-item">
      <a href="/forum-category.html?slug=${encodeURIComponent(state.topic.category.slug)}">
        ${escapeHtml(state.topic.category.title)}
      </a>
    </li>
    <li class="breadcrumb-item active" aria-current="page">
      ${escapeHtml(truncate(state.topic.title, 60))}
    </li>
  `;
}

function renderTopicHeader() {
  const container = document.getElementById('topic-header');
  const t = state.topic;
  const authorName = formatUserName(t.author);

  const badges = [];
  if (t.isPinned) badges.push('<span class="badge text-bg-warning">Закреплено</span>');
  if (t.isLocked) badges.push('<span class="badge text-bg-secondary">Закрыто</span>');

  const canModerate = isAuthenticated() && hasPermission('forum.moderate');
  const canDeleteAny = isAuthenticated() && hasPermission('forum.topic.delete.any');
  const canUpdateAny = isAuthenticated() && hasPermission('forum.topic.update.any');
  const isAuthor = isAuthenticated() && getCurrentUser()?.id === t.authorId;
  const canEditOwn = isAuthenticated() && hasPermission('forum.topic.update.own');
  const canDeleteOwn = isAuthenticated() && hasPermission('forum.topic.delete.own');

  const showModerationButtons = canModerate || canUpdateAny || canDeleteAny;
  const showAuthorButtons = isAuthor && (canEditOwn || canDeleteOwn);

  container.innerHTML = `
    <div class="card mb-4">
      <div class="card-body">
        <div class="d-flex justify-content-between align-items-start">
          <div>
            <h1 class="h3 mb-2">
              ${badges.join(' ')}
              ${escapeHtml(t.title)}
            </h1>
            <div class="text-muted small">
              Автор: <strong>${escapeHtml(authorName)}</strong>
              · ${formatDate(t.createdAt)}
              · Просмотров: ${t.viewsCount}
              · Сообщений: ${t.postsCount}
            </div>
          </div>
          ${
            showModerationButtons || showAuthorButtons
              ? `
            <div class="dropdown">
              <button class="btn btn-sm btn-outline-secondary" data-bs-toggle="dropdown">
                <i class="bi bi-three-dots-vertical"></i>
              </button>
              <ul class="dropdown-menu dropdown-menu-end">
                ${
                  canModerate
                    ? `
                  <li>
                    <button class="dropdown-item" data-action="pin">
                      <i class="bi bi-pin-angle me-2"></i>
                      ${t.isPinned ? 'Открепить' : 'Закрепить'}
                    </button>
                  </li>
                  <li>
                    <button class="dropdown-item" data-action="lock">
                      <i class="bi bi-lock me-2"></i>
                      ${t.isLocked ? 'Открыть' : 'Закрыть'}
                    </button>
                  </li>
                  <li><hr class="dropdown-divider"></li>
                `
                    : ''
                }
                ${
                  canUpdateAny || (isAuthor && canEditOwn)
                    ? `
                  <li>
                    <button class="dropdown-item" data-action="edit-title">
                      <i class="bi bi-pencil me-2"></i> Изменить заголовок
                    </button>
                  </li>
                `
                    : ''
                }
                ${
                  canDeleteAny || (isAuthor && canDeleteOwn)
                    ? `
                  <li>
                    <button class="dropdown-item text-danger" data-action="delete-topic">
                      <i class="bi bi-trash me-2"></i> Удалить тему
                    </button>
                  </li>
                `
                    : ''
                }
              </ul>
            </div>
          `
              : ''
          }
        </div>
      </div>
    </div>
  `;


  container.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => onTopicAction(btn.dataset.action));
  });

  initDropdowns(container);
}

// ============================================================
// Загрузка постов
// ============================================================

async function loadPosts() {
  const container = document.getElementById('posts-container');
  container.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border" role="status"></div>
    </div>
  `;

  try {
    const data = await apiGet(
      `/forum/topics/${encodeURIComponent(state.slug)}/posts?page=${state.page}&limit=${state.limit}`,
    );

    state.posts = data.items;
    state.total = data.total;
    state.pages = data.pages;

    renderPosts(data);
    renderReplyForm();
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger">${escapeHtml(e.message)}</div>
    `;
  }
}

function renderPostCard(post) {
  const isDeleted = post.isDeleted;
  const isOwn = isAuthenticated() && getCurrentUser()?.id === post.authorId;
  const canEditAny = isAuthenticated() && hasPermission('forum.post.update.any');
  const canEditOwn = isAuthenticated() && hasPermission('forum.post.update.own');
  const canDeleteAny = isAuthenticated() && hasPermission('forum.post.delete.any');
  const canDeleteOwn = isAuthenticated() && hasPermission('forum.post.delete.own');

  const canEdit = !isDeleted && (canEditAny || (isOwn && canEditOwn));
  const canDelete = !isDeleted && (canDeleteAny || (isOwn && canDeleteOwn));

  const authorName = formatUserName(post.author);
  const avatarLetter = (authorName ?? '?').charAt(0).toUpperCase();

  const isEditing = state.editingPostId === post.id;

  return `
    <div class="card" id="post-${post.id}">
      <div class="card-body">
        <div class="d-flex">
          <div class="me-3">
            <div class="badge text-bg-primary rounded-circle d-flex align-items-center justify-content-center"
                 style="width: 40px; height: 40px; font-size: 1.1rem;">
              ${escapeHtml(avatarLetter)}
            </div>
          </div>
          <div class="flex-grow-1 min-width-0">
            <div class="d-flex justify-content-between align-items-start mb-2">
              <div>
                <strong>${isDeleted ? 'Удалён' : escapeHtml(authorName ?? 'Неизвестный')}</strong>
                <span class="text-muted small ms-2">${formatDate(post.createdAt)}</span>
                ${
                  post.updatedAt !== post.createdAt && !isDeleted
                    ? '<span class="text-muted small ms-2">(изменено)</span>'
                    : ''
                }
              </div>
              ${
                (canEdit || canDelete) && !isEditing
                  ? `
                <div class="dropdown">
                  <button class="btn btn-sm btn-link text-muted" data-bs-toggle="dropdown">
                    <i class="bi bi-three-dots"></i>
                  </button>
                  <ul class="dropdown-menu dropdown-menu-end">
                    ${
                      canEdit
                        ? `
                      <li>
                        <button class="dropdown-item" data-action="edit-post" data-id="${post.id}">
                          <i class="bi bi-pencil me-2"></i> Редактировать
                        </button>
                      </li>
                    `
                        : ''
                    }
                    ${
                      canDelete
                        ? `
                      <li>
                        <button class="dropdown-item text-danger" data-action="delete-post" data-id="${post.id}">
                          <i class="bi bi-trash me-2"></i> Удалить
                        </button>
                      </li>
                    `
                        : ''
                    }
                  </ul>
                </div>
              `
                  : ''
              }
            </div>

            ${
              isEditing
                ? renderEditForm(post)
                : `
              <div class="markdown-content">
                ${
                  isDeleted
                    ? '<em class="text-muted">[Сообщение удалено]</em>'
                    : renderMarkdown(post.content)
                }
              </div>
            `
            }
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderEditForm(post) {
  return `
    <form data-edit-form="${post.id}">
      <textarea class="form-control font-monospace mb-2" rows="6"
                data-edit-content="${post.id}">${escapeHtml(post.content)}</textarea>
      <div class="d-flex gap-2">
        <button type="submit" class="btn btn-sm btn-primary">Сохранить</button>
        <button type="button" class="btn btn-sm btn-secondary" data-action="cancel-edit">
          Отмена
        </button>
      </div>
    </form>
  `;
}


// новый код
function renderPosts(data) {
  const container = document.getElementById('posts-container');

  if (!data.items.length) {
    container.innerHTML = `
      <div class="alert alert-info">В этой теме пока нет сообщений</div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="vstack gap-3">
      ${data.items.map(renderPostCard).join('')}
    </div>
    ${renderPagination(data)}
  `;

  container.querySelectorAll('[data-action="edit-post"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      startEditPost(btn.dataset.id);
    });
  });

  container.querySelectorAll('[data-action="delete-post"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onDeletePost(btn.dataset.id);
    });
  });


  container.querySelectorAll('[data-action="cancel-edit"]').forEach((btn) => {
    btn.addEventListener('click', () => cancelEditPost());
  });
  container.querySelectorAll('[data-edit-form]').forEach((form) => {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const postId = form.dataset.editForm;
      const textarea = form.querySelector(`[data-edit-content="${postId}"]`);
      onSavePost(postId, textarea.value);
    });
  });
  container.querySelectorAll('[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.page = parseInt(btn.dataset.page, 10);
      loadPosts();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  container.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => onTopicAction(btn.dataset.action));
  });

  initDropdowns(container);
}

function startEditPost(postId) {
  state.editingPostId = postId;
  renderPosts({
    items: state.posts,
    total: state.total,
    pages: state.pages,
  });
}

function cancelEditPost() {
  state.editingPostId = null;
  renderPosts({
    items: state.posts,
    total: state.total,
    pages: state.pages,
  });
}

async function onSavePost(postId, content) {
  const trimmed = String(content).trim();
  if (!trimmed) {
    toast('Сообщение не может быть пустым', 'error');
    return;
  }

  try {
    const updated = await apiPatch(`/forum/posts/${postId}`, {
      content: trimmed,
    });
    // Обновляем локально
    const idx = state.posts.findIndex((p) => p.id === postId);
    if (idx !== -1) state.posts[idx] = { ...state.posts[idx], ...updated };
    state.editingPostId = null;
    renderPosts({
      items: state.posts,
      total: state.total,
      pages: state.pages,
    });
    toast('Сообщение сохранено', 'success');
  } catch (e) {
    toast(e.message || 'Не удалось сохранить', 'error');
  }
}

async function onDeletePost(postId) {
  // Удаление поста
  const ok = await confirmDialog({
    title: 'Удаление сообщения',
    message: 'Удалить это сообщение?',
    confirmText: 'Удалить',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(`/forum/posts/${postId}`);
    // Обновляем локально
    const idx = state.posts.findIndex((p) => p.id === postId);
    if (idx !== -1) {
      state.posts[idx] = {
        ...state.posts[idx],
        isDeleted: true,
        content: '[Сообщение удалено]',
        author: null,
      };
    }
    renderPosts({ items: state.posts, total: state.total, pages: state.pages });
    toast('Сообщение удалено', 'success');
  } catch (e) {
    toast(e.message || 'Не удалось удалить', 'error');
  }
}

function renderPagination(data) {
  if (data.pages <= 1) return '';

  const prevDisabled = data.page <= 1 ? 'disabled' : '';
  const nextDisabled = data.page >= data.pages ? 'disabled' : '';

  return `
    <div class="d-flex justify-content-center mt-4">
      <ul class="pagination pagination-sm mb-0">
        <li class="page-item ${prevDisabled}">
          <button class="page-link" data-page="${data.page - 1}">Назад</button>
        </li>
        <li class="page-item disabled">
          <span class="page-link">Стр. ${data.page} из ${data.pages}</span>
        </li>
        <li class="page-item ${nextDisabled}">
          <button class="page-link" data-page="${data.page + 1}">Вперёд</button>
        </li>
      </ul>
    </div>
  `;
}

// ============================================================
// Форма ответа
// ============================================================

function renderReplyForm() {
  const container = document.getElementById('reply-container');

  if (!isAuthenticated()) {
    container.innerHTML = `
      <div class="alert alert-info">
        <a href="/login.html">Войдите</a> или
        <a href="/register.html">зарегистрируйтесь</a>, чтобы отвечать в теме.
      </div>
    `;
    return;
  }

  if (!hasPermission('forum.post.create')) {
    container.innerHTML = '';
    return;
  }

  if (state.topic.isLocked) {
    container.innerHTML = `
      <div class="alert alert-warning">
        <i class="bi bi-lock me-2"></i> Тема закрыта. Новые сообщения недоступны.
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h5 class="card-title mb-0">Ответить в теме</h5>
      </div>
      <form id="reply-form">
        <div class="card-body">
          <textarea id="reply-content" class="form-control font-monospace"
                    rows="6" placeholder="Ваше сообщение. Поддерживается Markdown."
                    required></textarea>
        </div>
        <div class="card-footer d-flex justify-content-end">
          <button type="submit" id="reply-btn" class="btn btn-primary">
            <i class="bi bi-send me-1"></i> Отправить
          </button>
        </div>
      </form>
    </div>
  `;

  const form = document.getElementById('reply-form');
  const btn = document.getElementById('reply-btn');

  form.addEventListener(
    'submit',
    withLoading(btn, async (e) => {
      e.preventDefault();
      const content = document.getElementById('reply-content').value.trim();
      if (!content) {
        toast('Сообщение не может быть пустым', 'error');
        return;
      }

      try {
        await apiPost(
          `/forum/topics/${encodeURIComponent(state.slug)}/posts`,
          { content },
        );
        document.getElementById('reply-content').value = '';
        toast('Сообщение отправлено', 'success');

        // Переходим на последнюю страницу, где появится новый пост
        state.page = state.pages;
        await loadPosts();
        // Скроллим к последнему посту
        setTimeout(() => {
          const posts = document.querySelectorAll('[id^="post-"]');
          if (posts.length) {
            posts[posts.length - 1].scrollIntoView({ behavior: 'smooth' });
          }
        }, 100);
      } catch (err) {
        toast(err.message || 'Не удалось отправить', 'error');
      }
    }),
  );
}

// ============================================================
// Действия с темой
// ============================================================

async function onTopicAction(action) {
  switch (action) {
    case 'pin':
      await updateTopic({ isPinned: !state.topic.isPinned });
      break;
    case 'lock':
      await updateTopic({ isLocked: !state.topic.isLocked });
      break;
    case 'edit-title':
      await editTitle();
      break;
    case 'delete-topic':
      await deleteTopic();
      break;
  }
}

async function updateTopic(patch) {
  try {
    const updated = await apiPatch(
      `/forum/topics/${state.topic.id}`,
      patch,
    );
    state.topic = { ...state.topic, ...updated };
    renderTopicHeader();
    renderReplyForm();
    toast('Тема обновлена', 'success');
  } catch (e) {
    toast(e.message || 'Не удалось обновить', 'error');
  }
}

async function editTitle() {
  const newTitle = await promptDialog({
    title: 'Изменение заголовка темы',
    message: 'Введите новый заголовок',
    value: state.topic.title,
    confirmText: 'Сохранить',
    maxLength: 200,
  });

  if (newTitle === null) return;             // отмена
  if (newTitle === state.topic.title) return; // без изменений

  try {
    const updated = await apiPatch(`/forum/topics/${state.topic.id}`, {
      title: newTitle,
    });
    state.topic = { ...state.topic, ...updated };
    document.title = `${updated.title} — Форум`;
    renderBreadcrumbs();
    renderTopicHeader();
    toast('Заголовок обновлён', 'success');
  } catch (e) {
    toast(e.message || 'Не удалось обновить', 'error');
  }
}

async function deleteTopic() {
  // Удаление темы
  const ok = await confirmDialog({
    title: 'Удаление темы',
    message: 'Удалить тему со всеми сообщениями? Действие необратимо.',
    confirmText: 'Удалить',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(`/forum/topics/${state.topic.id}`);
    toast('Тема удалена', 'success');
    // Возврат в категорию
    window.location.href = `/forum-category.html?slug=${encodeURIComponent(
      state.topic.category.slug,
    )}`;
  } catch (e) {
    toast(e.message || 'Не удалось удалить', 'error');
  }
}

// ============================================================
// Вспомогательные функции
// ============================================================

function showFatal(message) {
  document.querySelector('main').innerHTML = `
    <div class="text-center py-5">
      <h1 class="display-4 text-muted">Ошибка</h1>
      <p class="lead">${escapeHtml(message)}</p>
      <a href="/forum.html" class="btn btn-primary">К форуму</a>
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
    hour: '2-digit',
    minute: '2-digit',
  });
}

function truncate(str, n) {
  return str.length > n ? str.slice(0, n) + '…' : str;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}



