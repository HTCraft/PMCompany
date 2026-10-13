import { apiGet, apiDelete } from '../lib/api.js';
import { requireAuth } from '../lib/guard.js';
import { toast } from '../lib/ui.js';
import { renderLayout } from '../lib/layout.js';
import { initDropdowns } from '../lib/dropdown-init.js';
import { confirmDialog } from '../lib/confirm.js';
import {
  formatPrice,
  formatDateTime,
  escapeHtml,
} from '../lib/format.js';
import {
  LISTING_STATUS,
  statusLabel,
  statusBadgeClass,
} from '../lib/listing-status.js';

const state = {
  page: 1,
  limit: 20,
  total: 0,
  pages: 0,
  status: '',
  items: [],
};

(async function init() {
  try {
    await requireAuth();
    renderLayout({
      title: 'Мои объявления',
      activeMenu: 'my-listings',
      contentHtml: renderShell(),
    });
    bindToolbar();
    await loadListings();
  } catch (e) {
    console.error(e);
  }
})();

function renderShell() {
  return `
    <div class="card">
      <div class="card-header d-flex flex-wrap gap-2 align-items-center">
        <div class="me-auto">
          <select class="form-select form-select-sm" id="status-filter"
                  style="width: auto; display: inline-block;">
            <option value="">Все статусы</option>
            ${Object.entries(LISTING_STATUS)
              .map(
                ([key, val]) =>
                  `<option value="${key}">${escapeHtml(val.label)}</option>`,
              )
              .join('')}
          </select>
        </div>
        <a href="/my-listings-edit.html" class="btn btn-primary btn-sm">
          <i class="bi bi-plus-lg me-1"></i> Новое объявление
        </a>
      </div>

      <div class="card-body p-0" id="listings-container">
        <div class="text-center text-muted py-5">
          <div class="spinner-border" role="status"></div>
        </div>
      </div>

      <div class="card-footer" id="pagination-container"></div>
    </div>
  `;
}

function bindToolbar() {
  const statusFilter = document.getElementById('status-filter');
  statusFilter.addEventListener('change', () => {
    state.status = statusFilter.value;
    state.page = 1;
    loadListings();
  });
}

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

  try {
    const data = await apiGet(`/classifieds/my?${params.toString()}`);
    state.items = data.items;
    state.total = data.total;
    state.pages = data.pages;

    renderTable();
    renderPagination(data);
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger m-3">${escapeHtml(e.message)}</div>
    `;
  }
}

function renderTable() {
  const container = document.getElementById('listings-container');

  if (!state.items.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-5">
        <i class="bi bi-inbox fs-1"></i>
        <p class="mt-2">Объявлений пока нет</p>
        <a href="/my-listings-edit.html" class="btn btn-primary btn-sm">
          Создать первое объявление
        </a>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="table-responsive">
      <table class="table table-hover align-middle mb-0">
        <thead>
          <tr>
            <th style="width: 70px;">Фото</th>
            <th>Заголовок</th>
            <th>Категория</th>
            <th>Цена</th>
            <th>Статус</th>
            <th>Обновлено</th>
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

  // Инициализируем dropdown для меню действий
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
                    style="width: 60px; height: 60px; object-fit: cover; border-radius: 4px;">`
            : `<div class="bg-body-secondary d-flex align-items-center justify-content-center"
                    style="width: 60px; height: 60px; border-radius: 4px;">
                 <i class="bi bi-image text-muted"></i>
               </div>`
        }
      </td>
      <td>
        <a href="/classifieds-listing.html?slug=${encodeURIComponent(listing.slug)}"
           class="text-decoration-none fw-medium" target="_blank">
          ${escapeHtml(listing.title)}
        </a>
        ${
          listing._count?.images
            ? `<div class="text-muted small">${listing._count.images} фото</div>`
            : ''
        }
      </td>
      <td class="small">${escapeHtml(listing.category?.title ?? '—')}</td>
      <td class="small">${escapeHtml(formatPrice(listing.price, listing.currency))}</td>
      <td>
        <span class="badge ${statusBadgeClass(listing.status)}">
          ${escapeHtml(statusLabel(listing.status))}
        </span>
      </td>
      <td class="small text-muted">${formatDateTime(listing.updatedAt)}</td>
      <td class="text-end">
        <div class="dropdown">
          <button type="button" class="btn btn-sm btn-outline-secondary"
                  data-bs-toggle="dropdown" data-bs-strategy="fixed" aria-expanded="false">
            <i class="bi bi-three-dots-vertical"></i>
          </button>
          <ul class="dropdown-menu dropdown-menu-end">
            <li>
              <a class="dropdown-item" href="/my-listings-edit.html?id=${listing.id}">
                <i class="bi bi-pencil me-2"></i> Редактировать
              </a>
            </li>
            ${
              listing.status === 'DRAFT' || listing.status === 'REJECTED'
                ? `
              <li>
                <button type="button" class="dropdown-item"
                        data-action="submit" data-id="${listing.id}">
                  <i class="bi bi-send me-2"></i> На модерацию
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
                        data-action="sold" data-id="${listing.id}">
                  <i class="bi bi-check-lg me-2"></i> Пометить проданным
                </button>
              </li>
              <li>
                <a class="dropdown-item"
                   href="/classifieds-listing.html?slug=${encodeURIComponent(listing.slug)}"
                   target="_blank">
                  <i class="bi bi-eye me-2"></i> Посмотреть
                </a>
              </li>
            `
                : ''
            }
            ${
              listing.status !== 'ARCHIVED'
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
                      data-action="delete" data-id="${listing.id}"
                      data-title="${escapeHtml(listing.title)}">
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
    case 'submit':
      await onSimpleAction(id, 'submit', 'Отправить на модерацию?');
      break;
    case 'sold':
      await onSimpleAction(id, 'sold', 'Пометить объявление как проданное?');
      break;
    case 'archive':
      await onSimpleAction(id, 'archive', 'Убрать объявление в архив?');
      break;
    case 'delete':
      await onDelete(id);
      break;
  }
}

async function onSimpleAction(id, action, message) {
  const ok = await confirmDialog({
    title: 'Подтверждение',
    message,
    confirmText: 'Да',
    variant: 'primary',
  });
  if (!ok) return;

  try {
    const { apiPost } = await import('../lib/api.js');
    await apiPost(`/classifieds/my/${id}/${action}`, {});
    toast('Готово', 'success');
    await loadListings();
  } catch (e) {
    toast(e.message || 'Не удалось выполнить', 'error');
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
