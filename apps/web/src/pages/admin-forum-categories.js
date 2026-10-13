import {
  apiGet,
  apiPost,
  apiPatch,
  apiDelete,
} from '../lib/api.js';
import { requirePermission } from '../lib/guard.js';
import { toast, withLoading } from '../lib/ui.js';
import { renderLayout } from '../lib/layout.js';
import { Modal } from 'bootstrap';
import { initDropdowns } from '../lib/dropdown-init.js';
import { confirmDialog } from '../lib/confirm.js';
import { escapeHtml } from '../lib/format.js';

const state = {
  categories: [],
  editingId: null,        // null = создание, иначе редактирование
  modalInstance: null,
};

(async function init() {
  try {
    await requirePermission('forum.moderate');
    renderLayout({
      title: 'Категории форума',
      activeMenu: 'forum-categories',
      contentHtml: renderShell(),
    });
    bindToolbar();
    await loadCategories();
  } catch (e) {
    console.error(e);
  }
})();

function renderShell() {
  return `
    <div class="card">
      <div class="card-header d-flex justify-content-between align-items-center">
        <h5 class="card-title mb-0">Категории форума</h5>
        <button type="button" id="new-category-btn" class="btn btn-primary btn-sm">
          <i class="bi bi-plus-lg me-1"></i> Новая категория
        </button>
      </div>
      <div class="card-body p-0">
        <div id="categories-container">
          <div class="text-center text-muted py-5">
            <div class="spinner-border" role="status"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal для создания/редактирования категории -->
    <div class="modal fade" id="category-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog">
        <div class="modal-content">
          <form id="category-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title" id="category-modal-title">Категория</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"
                      aria-label="Закрыть"></button>
            </div>
            <div class="modal-body">
              <div class="mb-3">
                <label for="modal-title" class="form-label">
                  Название <span class="text-danger">*</span>
                </label>
                <input type="text" id="modal-title" class="form-control"
                       maxlength="200" required />
              </div>

              <div class="mb-3">
                <label for="modal-slug" class="form-label">
                  Slug <span class="text-danger">*</span>
                </label>
                <input type="text" id="modal-slug" class="form-control"
                       maxlength="100" required
                       pattern="[a-z0-9]+(?:-[a-z0-9]+)*" />
                <div class="form-text">
                  Только строчные латинские буквы, цифры и дефисы.
                </div>
              </div>

              <div class="mb-3">
                <label for="modal-description" class="form-label">Описание</label>
                <textarea id="modal-description" class="form-control"
                          rows="3" maxlength="1000"></textarea>
              </div>

              <div class="row">
                <div class="col-md-6">
                  <label for="modal-position" class="form-label">Порядок</label>
                  <input type="number" id="modal-position" class="form-control"
                         min="0" value="0" />
                  <div class="form-text">Меньше — выше в списке.</div>
                </div>
                <div class="col-md-6">
                  <label class="form-label d-block">Статус</label>
                  <div class="form-check form-switch mt-2">
                    <input type="checkbox" class="form-check-input"
                           id="modal-isActive" checked />
                    <label class="form-check-label" for="modal-isActive">
                      Активна
                    </label>
                  </div>
                </div>
              </div>

              <div id="modal-error" class="alert alert-danger d-none mt-3 mb-0"></div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary"
                      data-bs-dismiss="modal">Отмена</button>
              <button type="submit" id="modal-save-btn" class="btn btn-primary">
                Сохранить
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;
}

function bindToolbar() {
  const newBtn = document.getElementById('new-category-btn');
  newBtn.addEventListener('click', () => openModal(null));

  const form = document.getElementById('category-form');
  const saveBtn = document.getElementById('modal-save-btn');
  form.addEventListener(
    'submit',
    withLoading(saveBtn, async (e) => {
      e.preventDefault();
      await onSave();
    }),
  );
}

async function loadCategories() {
  const container = document.getElementById('categories-container');
  container.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border" role="status"></div>
    </div>
  `;

  try {
    // Используем админский эндпоинт — видит все категории, включая неактивные
    state.categories = await apiGet('/forum/admin/categories');
    renderTable();
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger m-3">${escapeHtml(e.message)}</div>
    `;
  }
}

function renderTable() {
  const container = document.getElementById('categories-container');

  if (!state.categories.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-5">
        <i class="bi bi-inbox fs-1"></i>
        <p class="mt-2">Категорий пока нет</p>
      </div>
    `;
    return;
  }

  // Сортируем по position
  const sorted = [...state.categories].sort(
    (a, b) => a.position - b.position || a.title.localeCompare(b.title),
  );

  container.innerHTML = `
    <table class="table table-hover align-middle mb-0">
      <thead>
        <tr>
          <th style="width: 80px;">Порядок</th>
          <th>Название</th>
          <th>Slug</th>
          <th>Тем</th>
          <th>Статус</th>
          <th class="text-end">Действия</th>
        </tr>
      </thead>
      <tbody>
        ${sorted.map(renderRow).join('')}
      </tbody>
    </table>
  `;

  container.querySelectorAll('[data-action="edit"]').forEach((btn) => {
    btn.addEventListener('click', () => onEdit(btn.dataset.id));
  });
  container.querySelectorAll('[data-action="delete"]').forEach((btn) => {
    btn.addEventListener('click', () => onDelete(btn.dataset.id));
  });
}

function renderRow(cat) {
  const topicsCount = cat._count?.topics ?? 0;
  const statusBadge = cat.isActive
    ? '<span class="badge text-bg-success">Активна</span>'
    : '<span class="badge text-bg-secondary">Скрыта</span>';

  return `
    <tr>
      <td><span class="badge text-bg-light">${cat.position}</span></td>
      <td>
        <div class="fw-medium">${escapeHtml(cat.title)}</div>
        ${
          cat.description
            ? `<div class="text-muted small">${escapeHtml(truncate(cat.description, 80))}</div>`
            : ''
        }
      </td>
      <td><code>${escapeHtml(cat.slug)}</code></td>
      <td>${topicsCount}</td>
      <td>${statusBadge}</td>
      <td class="text-end">
        <button type="button" class="btn btn-sm btn-outline-secondary"
                data-action="edit" data-id="${cat.id}" title="Редактировать">
          <i class="bi bi-pencil"></i>
        </button>
        <button type="button" class="btn btn-sm btn-outline-danger"
                data-action="delete" data-id="${cat.id}"
                title="Удалить" ${topicsCount > 0 ? 'disabled' : ''}>
          <i class="bi bi-trash"></i>
        </button>
      </td>
    </tr>
  `;
}

// ============================================================
// Модальное окно
// ============================================================

function openModal(categoryId) {
  state.editingId = categoryId;

  const modalEl = document.getElementById('category-modal');
  if (!state.modalInstance) {
    state.modalInstance = new Modal(modalEl);
  }

  const titleEl = document.getElementById('category-modal-title');
  const titleInput = document.getElementById('modal-title');
  const slugInput = document.getElementById('modal-slug');
  const descInput = document.getElementById('modal-description');
  const posInput = document.getElementById('modal-position');
  const activeInput = document.getElementById('modal-isActive');
  const errorBox = document.getElementById('modal-error');

  // Сброс ошибок
  errorBox.classList.add('d-none');
  errorBox.textContent = '';

  if (categoryId) {
    const cat = state.categories.find((c) => c.id === categoryId);
    titleEl.textContent = 'Редактирование категории';
    titleInput.value = cat.title;
    slugInput.value = cat.slug;
    descInput.value = cat.description ?? '';
    posInput.value = cat.position;
    activeInput.checked = cat.isActive;
  } else {
    titleEl.textContent = 'Новая категория';
    titleInput.value = '';
    slugInput.value = '';
    descInput.value = '';
    // Ставим позицию после последней
    const maxPos = state.categories.reduce(
      (max, c) => Math.max(max, c.position),
      0,
    );
    posInput.value = maxPos + 10;
    activeInput.checked = true;
  }

  state.modalInstance.show();

  // Фокус на первое поле после открытия
  modalEl.addEventListener(
    'shown.bs.modal',
    () => {
      titleInput.focus();
    },
    { once: true },
  );
}

async function onSave() {
  const errorBox = document.getElementById('modal-error');
  const title = document.getElementById('modal-title').value.trim();
  const slug = document.getElementById('modal-slug').value.trim();
  const description = document.getElementById('modal-description').value.trim();
  const position = parseInt(document.getElementById('modal-position').value, 10);
  const isActive = document.getElementById('modal-isActive').checked;

  errorBox.classList.add('d-none');

  if (!title || !slug) {
    showModalError('Заполните название и slug');
    return;
  }

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    showModalError('Slug может содержать только строчные латинские буквы, цифры и дефисы');
    return;
  }

  const payload = {
    title,
    slug,
    description: description || undefined,
    position: isNaN(position) ? 0 : position,
    isActive,
  };

  try {
    if (state.editingId) {
      await apiPatch(`/forum/admin/categories/${state.editingId}`, payload);
      toast('Категория обновлена', 'success');
    } else {
      await apiPost('/forum/admin/categories', payload);
      toast('Категория создана', 'success');
    }

    state.modalInstance.hide();
    await loadCategories();
  } catch (e) {
    showModalError(e.message || 'Не удалось сохранить');
  }
}

function showModalError(message) {
  const errorBox = document.getElementById('modal-error');
  errorBox.textContent = message;
  errorBox.classList.remove('d-none');
}

// ============================================================
// Редактирование / удаление
// ============================================================

function onEdit(id) {
  openModal(id);
}

async function onDelete(id) {
  const cat = state.categories.find((c) => c.id === id);
  if (!cat) return;

  if (cat._count?.topics > 0) {
    toast(
      `Нельзя удалить: в категории ${cat._count.topics} тем`,
      'error',
    );
    return;
  }

  const ok = await confirmDialog({
    title: 'Удаление категории',
    message: `Удалить категорию "${cat.title}"? Действие необратимо.`,
    confirmText: 'Удалить',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(`/forum/admin/categories/${id}`);
    toast('Категория удалена', 'success');
    await loadCategories();
  } catch (e) {
    toast(e.message || 'Не удалось удалить', 'error');
  }
}

// ============================================================
// Вспомогательные
// ============================================================

function truncate(str, n) {
  return str.length > n ? str.slice(0, n) + '…' : str;
}
