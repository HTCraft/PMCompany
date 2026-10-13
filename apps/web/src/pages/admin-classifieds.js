import {
  apiGet,
  apiPost,
  apiDelete,
} from '../lib/api.js';
import { requirePermission } from '../lib/guard.js';
import { toast } from '../lib/ui.js';
import { renderLayout  } from '../lib/layout.js';
import { initDropdowns } from '../lib/dropdown-init.js';
import { confirmDialog } from '../lib/confirm.js';
import { promptDialog } from '../lib/prompt.js';
import {
  formatPrice,
  formatDateTime,
  formatUserName,
  escapeHtml,
} from '../lib/format.js';
import {
  LISTING_STATUS,
  statusLabel,
  statusBadgeClass,
} from '../lib/listing-status.js';
import { renderMarkdown } from '../lib/markdown.js';
import { Modal } from 'bootstrap';

const state = {
  page: 1,
  limit: 20,
  total: 0,
  pages: 0,
  status: 'PENDING',   // по умолчанию — очередь модерации
  categorySlug: '',
  search: '',
  items: [],
  categories: [],
  counts: { PENDING: 0, PUBLISHED: 0, REJECTED: 0 },
  previewListing: null,
  previewModal: null,
};

(async function init() {
  try {
    await requirePermission('classifieds.moderate');

    // Загружаем категории для фильтра
    try {
      state.categories = await apiGet('/classifieds/admin/categories');
    } catch {
      state.categories = [];
    }

    renderLayout({
      title: 'Модерация объявлений',
      activeMenu: 'classifieds-moderation',
      contentHtml: renderShell(),
    });

    bindToolbar();
    await loadListings();
  } catch (e) {
    console.error('[admin-classifieds] ошибка инициализации:', e);
  }
})();

// ============================================================
// Разметка
// ============================================================

function renderShell() {
  const categoryOptions = state.categories
    .map(
      (c) =>
        `<option value="${escapeHtml(c.slug)}">${escapeHtml(c.title)}</option>`,
    )
    .join('');

  return `
    <div class="card mb-3">
      <div class="card-body d-flex flex-wrap gap-2 align-items-center"
           id="status-counters"></div>
    </div>

    <div class="card">
      <div class="card-header d-flex flex-wrap gap-2 align-items-center">
        <div class="me-auto d-flex gap-2 flex-wrap">
          <select class="form-select form-select-sm" id="status-filter"
                  style="width: auto;">
            <option value="">Все статусы</option>
            ${Object.entries(LISTING_STATUS)
              .map(
                ([key, val]) =>
                  `<option value="${key}" ${key === 'PENDING' ? 'selected' : ''}>${escapeHtml(val.label)}</option>`,
              )
              .join('')}
          </select>
          <select class="form-select form-select-sm" id="category-filter"
                  style="width: auto;">
            <option value="">Все категории</option>
            ${categoryOptions}
          </select>
        </div>
        <input type="search" class="form-control form-control-sm"
               id="search-input" placeholder="Поиск..." style="width: 250px;" />
      </div>

      <div class="card-body p-0" id="listings-container">
        <div class="text-center text-muted py-5">
          <div class="spinner-border" role="status"></div>
        </div>
      </div>

      <div class="card-footer" id="pagination-container"></div>
    </div>

    <!-- Модальное окно просмотра -->
    <div class="modal fade" id="preview-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog modal-xl modal-dialog-scrollable">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title" id="preview-title">Объявление</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal"
                    aria-label="Закрыть"></button>
          </div>
          <div class="modal-body" id="preview-body"></div>
          <div class="modal-footer" id="preview-footer"></div>
        </div>
      </div>
    </div>
  `;
}

function bindToolbar() {
  const statusFilter = document.getElementById('status-filter');
  const categoryFilter = document.getElementById('category-filter');
  const searchInput = document.getElementById('search-input');

  statusFilter.addEventListener('change', () => {
    state.status = statusFilter.value;
    state.page = 1;
    loadListings();
  });

  categoryFilter.addEventListener('change', () => {
    state.categorySlug = categoryFilter.value;
    state.page = 1;
    loadListings();
  });

  let searchTimer;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = searchInput.value.trim();
      state.page = 1;
      loadListings();
    }, 400);
  });
}

// ============================================================
// Загрузка и рендер списка
// ============================================================

async function loadListings() {
  const container = document.getElementById('listings-container');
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
  if (state.categorySlug) params.set('categorySlug', state.categorySlug);
  if (state.search) params.set('search', state.search);

  try {
    const data = await apiGet(`/classifieds/admin/all?${params.toString()}`);
    state.items = data.items;
    state.total = data.total;
    state.pages = data.pages;

    renderTable();
    renderPagination(data);
    await updateCounters();
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger m-3">${escapeHtml(e.message)}</div>
    `;
  }
}

async function updateCounters() {
  // Загружаем счётчики для PENDING, PUBLISHED, REJECTED
  const statuses = ['PENDING', 'PUBLISHED', 'REJECTED'];
  const counters = document.getElementById('status-counters');

  try {
    const results = await Promise.all(
      statuses.map((s) =>
        apiGet(`/classifieds/admin/all?status=${s}&page=1&limit=1`),
      ),
    );

    statuses.forEach((s, i) => {
      state.counts[s] = results[i].total;
    });

    counters.innerHTML = `
      <div class="text-muted small me-auto">Быстрые фильтры:</div>
      <button type="button" class="btn btn-sm btn-outline-warning"
              data-quick-status="PENDING">
        На модерации: <strong>${state.counts.PENDING}</strong>
      </button>
      <button type="button" class="btn btn-sm btn-outline-success"
              data-quick-status="PUBLISHED">
        Опубликовано: <strong>${state.counts.PUBLISHED}</strong>
      </button>
      <button type="button" class="btn btn-sm btn-outline-danger"
              data-quick-status="REJECTED">
        Отклонено: <strong>${state.counts.REJECTED}</strong>
      </button>
    `;

    counters.querySelectorAll('[data-quick-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const status = btn.dataset.quickStatus;
        state.status = status;
        state.page = 1;
        document.getElementById('status-filter').value = status;
        loadListings();
      });
    });
  } catch (e) {
    counters.innerHTML = '';
  }
}

function renderTable() {
  const container = document.getElementById('listings-container');

  if (!state.items.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-5">
        <i class="bi bi-inbox fs-1"></i>
        <p class="mt-2">Объявлений по фильтру не найдено</p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="table-responsive">
      <table class="table table-hover align-middle mb-0">
        <thead>
          <tr>
            <th style="width: 60px;">Фото</th>
            <th>Заголовок</th>
            <th>Автор</th>
            <th>Категория</th>
            <th>Цена</th>
            <th>Статус</th>
            <th>Создано</th>
            <th class="text-end">Действия</th>
          </tr>
        </thead>
        <tbody>
          ${state.items.map(renderRow).join('')}
        </tbody>
      </table>
    </div>
  `;

  container.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleAction(btn.dataset.action, btn.dataset.id);
    });
  });

  initDropdowns(container);
}

function renderRow(listing) {
  const img = listing.images?.[0];
  const imageUrl = img ? `/uploads/listings/${img.filename}` : null;

  return `
    <tr>
      <td>
        ${
          imageUrl
            ? `<img src="${imageUrl}" alt=""
                    style="width: 50px; height: 50px; object-fit: cover; border-radius: 4px; cursor: pointer;"
                    data-action="preview" data-id="${listing.id}">`
            : `<div class="bg-body-secondary d-flex align-items-center justify-content-center"
                    style="width: 50px; height: 50px; border-radius: 4px; cursor: pointer;"
                    data-action="preview" data-id="${listing.id}">
                 <i class="bi bi-image text-muted"></i>
               </div>`
        }
      </td>
      <td>
        <a href="#" class="text-decoration-none fw-medium text-body"
           data-action="preview" data-id="${listing.id}">
          ${escapeHtml(listing.title)}
        </a>
      </td>
      <td class="small">${escapeHtml(formatUserName(listing.author))}</td>
      <td class="small">${escapeHtml(listing.category?.title ?? '—')}</td>
      <td class="small">${escapeHtml(formatPrice(listing.price, listing.currency))}</td>
      <td>
        <span class="badge ${statusBadgeClass(listing.status)}">
          ${escapeHtml(statusLabel(listing.status))}
        </span>
      </td>
      <td class="small text-muted">${formatDateTime(listing.createdAt)}</td>
      <td class="text-end">
        <div class="dropdown">
          <button type="button" class="btn btn-sm btn-outline-secondary"
                  data-bs-toggle="dropdown" data-bs-strategy="fixed"
                  aria-expanded="false">
            <i class="bi bi-three-dots-vertical"></i>
          </button>
          <ul class="dropdown-menu dropdown-menu-end">
            <li>
              <button type="button" class="dropdown-item"
                      data-action="preview" data-id="${listing.id}">
                <i class="bi bi-eye me-2"></i> Просмотреть
              </button>
            </li>
            ${
              listing.status === 'PENDING'
                ? `
              <li>
                <button type="button" class="dropdown-item text-success"
                        data-action="approve" data-id="${listing.id}">
                  <i class="bi bi-check-lg me-2"></i> Одобрить
                </button>
              </li>
              <li>
                <button type="button" class="dropdown-item text-danger"
                        data-action="reject" data-id="${listing.id}">
                  <i class="bi bi-x-lg me-2"></i> Отклонить
                </button>
              </li>
            `
                : ''
            }
            ${
              listing.status === 'PUBLISHED'
                ? `
              <li>
                <button type="button" class="dropdown-item"
                        data-action="archive" data-id="${listing.id}">
                  <i class="bi bi-archive me-2"></i> В архив
                </button>
              </li>
            `
                : ''
            }
            <li><hr class="dropdown-divider"></li>
            <li>
              <button type="button" class="dropdown-item text-danger"
                      data-action="delete" data-id="${listing.id}">
                <i class="bi bi-trash me-2"></i> Удалить
              </button>
            </li>
          </ul>
        </div>
      </td>
    </tr>
  `;
}

function renderPagination(data) {
  const container = document.getElementById('pagination-container');
  if (data.pages <= 1) {
    container.innerHTML = `<div class="text-muted small">Всего: ${data.total}</div>`;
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
      loadListings();
    });
  });
}

// ============================================================
// Действия
// ============================================================

async function handleAction(action, id) {
  switch (action) {
    case 'preview':
      await openPreview(id);
      break;
    case 'approve':
      await onApprove(id);
      break;
    case 'reject':
      await onReject(id);
      break;
    case 'archive':
      await onArchive(id);
      break;
    case 'delete':
      await onDelete(id);
      break;
  }
}

async function onApprove(id) {
  const listing = state.items.find((l) => l.id === id);
  if (!listing) return;

  const ok = await confirmDialog({
    title: 'Одобрить объявление',
    message: `Опубликовать объявление "${listing.title}"?`,
    confirmText: 'Одобрить',
    variant: 'success',
  });
  if (!ok) return;

  try {
    await apiPost(`/classifieds/admin/${id}/moderate`, {
      status: 'PUBLISHED',
    });
    toast('Объявление одобрено', 'success');
    await loadListings();
  } catch (e) {
    toast(e.message || 'Не удалось одобрить', 'error');
  }
}

async function onReject(id) {
  const listing = state.items.find((l) => l.id === id);
  if (!listing) return;

  const reason = await promptDialog({
    title: 'Отклонить объявление',
    message: `Укажите причину отклонения для "${listing.title}"`,
    placeholder: 'Например: нарушает правила, недостаточно информации',
    confirmText: 'Отклонить',
    maxLength: 1000,
  });
  if (reason === null) return;

  try {
    await apiPost(`/classifieds/admin/${id}/moderate`, {
      status: 'REJECTED',
      moderationNote: reason,
    });
    toast('Объявление отклонено', 'success');
    await loadListings();
  } catch (e) {
    toast(e.message || 'Не удалось отклонить', 'error');
  }
}

async function onArchive(id) {
  const ok = await confirmDialog({
    title: 'В архив',
    message: 'Убрать объявление в архив? Оно перестанет отображаться публично.',
    confirmText: 'В архив',
    variant: 'warning',
  });
  if (!ok) return;

  try {
    // У админа нет своего /archive — используем модерацию
    await apiPost(`/classifieds/admin/${id}/moderate`, {
      status: 'ARCHIVED',
    });
    toast('Объявление в архиве', 'success');
    await loadListings();
  } catch (e) {
    toast(e.message || 'Не удалось архивировать', 'error');
  }
}

async function onDelete(id) {
  const listing = state.items.find((l) => l.id === id);
  if (!listing) return;

  const ok = await confirmDialog({
    title: 'Удаление объявления',
    message: `Удалить объявление "${listing.title}"? Действие необратимо.`,
    confirmText: 'Удалить',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(`/classifieds/my/${id}`);
    toast('Объявление удалено', 'success');
    await loadListings();
  } catch (e) {
    toast(e.message || 'Не удалось удалить', 'error');
  }
}

// ============================================================
// Модальное окно просмотра
// ============================================================

async function openPreview(id) {
  const modalEl = document.getElementById('preview-modal');
  if (!state.previewModal) {
    state.previewModal = new Modal(modalEl);
  }

  const body = document.getElementById('preview-body');
  const footer = document.getElementById('preview-footer');
  const titleEl = document.getElementById('preview-title');

  body.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border" role="status"></div>
    </div>
  `;
  footer.innerHTML = '';
  titleEl.textContent = 'Загрузка...';

  state.previewModal.show();

  try {
    const listing = await apiGet(`/classifieds/admin/${id}`);
    state.previewListing = listing;
    titleEl.textContent = listing.title;
    renderPreview(listing);
  } catch (e) {
    body.innerHTML = `
      <div class="alert alert-danger">${escapeHtml(e.message)}</div>
    `;
  }
}

function renderPreview(listing) {
  const body = document.getElementById('preview-body');
  const footer = document.getElementById('preview-footer');

  const images = listing.images ?? [];
  const firstImg = images[0];

  body.innerHTML = `
    <div class="row g-3">
      <div class="col-md-5">
        ${
          firstImg
            ? `<img src="/uploads/listings/${firstImg.filename}" alt=""
                    class="img-fluid rounded mb-2">`
            : `<div class="bg-body-secondary rounded d-flex align-items-center justify-content-center"
                    style="height: 250px;">
                 <i class="bi bi-image fs-1 text-muted"></i>
               </div>`
        }
        ${
          images.length > 1
            ? `
          <div class="d-flex gap-2 flex-wrap">
            ${images
              .map(
                (img) => `
              <img src="/uploads/listings/${img.filename}" alt=""
                   class="rounded" style="width: 60px; height: 60px; object-fit: cover;">
            `,
              )
              .join('')}
          </div>
        `
            : ''
        }
      </div>
      <div class="col-md-7">
        <div class="mb-3">
          <span class="badge ${statusBadgeClass(listing.status)}">
            ${escapeHtml(statusLabel(listing.status))}
          </span>
        </div>
        <h3>${escapeHtml(listing.title)}</h3>
        <p class="display-6 text-primary">
          ${escapeHtml(formatPrice(listing.price, listing.currency))}
        </p>
        <ul class="list-unstyled text-muted small">
          <li><i class="bi bi-tag me-2"></i>${escapeHtml(listing.category?.title ?? '—')}</li>
          <li><i class="bi bi-person me-2"></i>${escapeHtml(formatUserName(listing.author))}</li>
          ${listing.contactPhone ? `<li><i class="bi bi-telephone me-2"></i>${escapeHtml(listing.contactPhone)}</li>` : ''}
          ${listing.contactEmail ? `<li><i class="bi bi-envelope me-2"></i>${escapeHtml(listing.contactEmail)}</li>` : ''}
          ${listing.location ? `<li><i class="bi bi-geo-alt me-2"></i>${escapeHtml(listing.location)}</li>` : ''}
          <li><i class="bi bi-calendar me-2"></i>${formatDateTime(listing.createdAt)}</li>
        </ul>
      </div>

      <div class="col-12">
        <hr>
        <h5>Описание</h5>
        <div class="markdown-content">
          ${renderMarkdown(listing.description)}
        </div>
      </div>
    </div>
  `;

  // Кнопки действий в футере
  const buttons = [];

  if (listing.status === 'PENDING') {
    buttons.push(`
      <button type="button" class="btn btn-success" data-preview-action="approve">
        <i class="bi bi-check-lg me-1"></i> Одобрить
      </button>
      <button type="button" class="btn btn-danger" data-preview-action="reject">
        <i class="bi bi-x-lg me-1"></i> Отклонить
      </button>
    `);
  }

  buttons.push(`
    <a href="/classifieds-listing.html?slug=${encodeURIComponent(listing.slug)}"
       target="_blank" class="btn btn-outline-secondary">
      <i class="bi bi-box-arrow-up-right me-1"></i> Открыть на сайте
    </a>
  `);

  footer.innerHTML = buttons.join('');

  footer.querySelectorAll('[data-preview-action]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const action = btn.dataset.previewAction;
      state.previewModal.hide();
      if (action === 'approve') await onApprove(listing.id);
      if (action === 'reject') await onReject(listing.id);
    });
  });
}
