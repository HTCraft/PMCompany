import { apiGet, apiDelete } from '../lib/api.js';
import { requirePermission } from '../lib/guard.js';
import { toast } from '../lib/ui.js';
import { renderLayout } from '../lib/layout.js';
import { confirmDialog } from '../lib/confirm.js';
import { escapeHtml } from '../lib/format.js';

const state = {
  page: 1,
  limit: 20,
  status: '',
  search: '',
  total: 0,
};

(async function init() {
  try {
    await requirePermission('pages.view');
    renderLayout({
      title: 'Страницы',
      activeMenu: 'pages',
      contentHtml: renderShell(),
    });
    bindToolbar();
    await loadPages();
  } catch (e) {
    console.error(e);
  }
})();

function renderShell() {
  return `
    <div class="card">
      <div class="card-header d-flex flex-wrap gap-2 align-items-center">
        <div class="me-auto">
          <select class="form-select form-select-sm" id="filter-status" style="width: auto; display: inline-block;">
            <option value="">Все статусы</option>
            <option value="DRAFT">Черновики</option>
            <option value="PUBLISHED">Опубликованные</option>
            <option value="ARCHIVED">Архив</option>
          </select>
        </div>
        <div>
          <input type="search" class="form-control form-control-sm"
                 id="search-input" placeholder="Поиск по названию или slug"
                 style="width: 250px;" />
        </div>
        <a href="/admin/pages-edit.html" class="btn btn-primary btn-sm">
          <i class="bi bi-plus-lg me-1"></i> Новая страница
        </a>
      </div>
      <div class="card-body p-0">
        <div id="pages-table-container">
          <div class="text-center text-muted py-5">
            <div class="spinner-border" role="status"></div>
            <p class="mt-2 mb-0">Загрузка...</p>
          </div>
        </div>
      </div>
      <div class="card-footer" id="pagination-container"></div>
    </div>
  `;
}

function bindToolbar() {
  const statusSelect = document.getElementById('filter-status');
  const searchInput = document.getElementById('search-input');

  statusSelect.addEventListener('change', () => {
    state.status = statusSelect.value;
    state.page = 1;
    loadPages();
  });

  let searchTimer;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = searchInput.value.trim();
      state.page = 1;
      loadPages();
    }, 300);
  });
}

async function loadPages() {
  const container = document.getElementById('pages-table-container');
  container.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border" role="status"></div>
    </div>
  `;

  const params = new URLSearchParams({
    page: state.page,
    limit: state.limit,
  });
  if (state.status) params.set('status', state.status);
  if (state.search) params.set('search', state.search);

  try {
    const data = await apiGet(`/pages?${params.toString()}`);
    state.total = data.total;
    renderTable(data.items);
    renderPagination(data);
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger m-3">${escapeHtml(e.message)}</div>
    `;
  }
}

function renderTable(items) {
  const container = document.getElementById('pages-table-container');

  if (!items.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-5">
        <i class="bi bi-file-earmark-text fs-1"></i>
        <p class="mt-2">Страниц пока нет</p>
        <a href="/admin/pages-edit.html" class="btn btn-primary btn-sm">
          Создать первую страницу
        </a>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <table class="table table-hover align-middle mb-0">
      <thead>
        <tr>
          <th>Заголовок</th>
          <th>Slug</th>
          <th>Статус</th>
          <th>Автор</th>
          <th>Опубликовано</th>
          <th>Обновлено</th>
          <th class="text-end">Действия</th>
        </tr>
      </thead>
      <tbody>
        ${items.map(renderRow).join('')}
      </tbody>
    </table>
  `;

  container.querySelectorAll('[data-action="delete"]').forEach((btn) => {
    btn.addEventListener('click', () => onDelete(btn.dataset.id, btn.dataset.title));
  });
}

function renderRow(page) {
  const authorName = page.author
    ? [page.author.firstName, page.author.lastName].filter(Boolean).join(' ') ||
      page.author.email
    : '—';

  return `
    <tr>
      <td>
        <div class="fw-medium">${escapeHtml(page.title)}</div>
        ${page.excerpt ? `<div class="text-muted small">${escapeHtml(truncate(page.excerpt, 60))}</div>` : ''}
      </td>
      <td><code>${escapeHtml(page.slug)}</code></td>
      <td>${renderStatusBadge(page.status)}</td>
      <td class="small">${escapeHtml(authorName)}</td>
      <td class="small text-muted">${formatDate(page.publishedAt)}</td>
      <td class="small text-muted">${formatDate(page.updatedAt)}</td>
      <td class="text-end">
        <a href="/admin/pages-edit.html?id=${page.id}"
           class="btn btn-sm btn-outline-secondary" title="Редактировать">
          <i class="bi bi-pencil"></i>
        </a>
        <button type="button" class="btn btn-sm btn-outline-danger"
                data-action="delete" data-id="${page.id}"
                data-title="${escapeHtml(page.title)}" title="Удалить">
          <i class="bi bi-trash"></i>
        </button>
      </td>
    </tr>
  `;
}

function renderStatusBadge(status) {
  const map = {
    DRAFT: { label: 'Черновик', cls: 'text-bg-secondary' },
    PUBLISHED: { label: 'Опубликовано', cls: 'text-bg-success' },
    ARCHIVED: { label: 'Архив', cls: 'text-bg-warning' },
  };
  const v = map[status] ?? { label: status, cls: 'text-bg-light' };
  return `<span class="badge ${v.cls}">${v.label}</span>`;
}

function renderPagination(data) {
  const container = document.getElementById('pagination-container');
  if (data.pages <= 1) {
    container.innerHTML = `
      <div class="text-muted small">
        Всего: ${data.total}
      </div>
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
      loadPages();
    });
  });
}

async function onDelete(id, title) {
  const ok = await confirmDialog({
    title: 'Удаление страницы',
    message: `Удалить страницу "${title}"? Действие необратимо.`,
    confirmText: 'Удалить',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(`/pages/${id}`);
    toast('Страница удалена', 'success');
    await loadPages();
  } catch (e) {
    toast(e.message || 'Не удалось удалить', 'error');
  }
}

function truncate(str, n) {
  return str.length > n ? str.slice(0, n) + '…' : str;
}

function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  return d.toLocaleDateString('ru-RU', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}
