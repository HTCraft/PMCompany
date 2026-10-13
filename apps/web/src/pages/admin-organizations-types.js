import {
  apiGet,
  apiPost,
  apiPatch,
  apiDelete,
} from '../lib/api.js';
import { requirePermission } from '../lib/guard.js';
import { toast, withLoading } from '../lib/ui.js';
import { renderLayout } from '../lib/layout.js';
import { confirmDialog } from '../lib/confirm.js';
import { Modal } from 'bootstrap';
import { escapeHtml } from '../lib/format.js';

const state = {
  types: [],
  editingId: null,
  modal: null,
};

(async function init() {
  try {
    await requirePermission('organizations.types.manage');

    renderLayout({
      title: 'Типы подразделений',
      activeMenu: 'organizations',
      contentHtml: renderShell(),
    });

    bindToolbar();
    initModal();
    await loadTypes();
  } catch (e) {
    console.error(e);
  }
})();

// ============================================================
// Разметка
// ============================================================

function renderShell() {
  return `
    <nav aria-label="breadcrumb">
      <ol class="breadcrumb">
        <li class="breadcrumb-item"><a href="/admin/organizations.html">Оргструктура</a></li>
        <li class="breadcrumb-item active">Типы подразделений</li>
      </ol>
    </nav>

    <div class="card">
      <div class="card-header d-flex justify-content-between align-items-center">
        <h5 class="card-title mb-0">
          <i class="bi bi-tags me-2"></i> Типы подразделений
        </h5>
        <button type="button" id="create-btn" class="btn btn-primary btn-sm">
          <i class="bi bi-plus-lg me-1"></i> Новый тип
        </button>
      </div>

      <div class="card-body p-0" id="list-container">
        <div class="text-center text-muted py-5">
          <div class="spinner-border" role="status"></div>
        </div>
      </div>
    </div>

    <!-- Модалка -->
    <div class="modal fade" id="type-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog">
        <div class="modal-content">
          <form id="type-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title" id="modal-title">Тип подразделения</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"
                      aria-label="Закрыть"></button>
            </div>
            <div class="modal-body">
              <div class="mb-3">
                <label for="field-displayName" class="form-label">
                  Название <span class="text-danger">*</span>
                </label>
                <input type="text" id="field-displayName" class="form-control"
                       maxlength="100" required />
              </div>

              <div class="mb-3">
                <label for="field-name" class="form-label">
                  Имя (латиница) <span class="text-danger">*</span>
                </label>
                <input type="text" id="field-name" class="form-control"
                       maxlength="50" required
                       pattern="[a-z0-9]+(?:-[a-z0-9]+)*" />
                <div class="form-text">
                  Только строчные латинские буквы, цифры и дефисы.
                </div>
              </div>

              <div class="mb-3">
                <label for="field-description" class="form-label">Описание</label>
                <textarea id="field-description" class="form-control"
                          rows="2" maxlength="500"></textarea>
              </div>

              <div class="row g-3">
                <div class="col-md-6">
                  <label for="field-defaultLevel" class="form-label">
                    Уровень по умолчанию
                  </label>
                  <input type="number" id="field-defaultLevel" class="form-control"
                         min="0" placeholder="Не задан" />
                  <div class="form-text">0 — компания, 1 — департамент и т.д.</div>
                </div>
                <div class="col-md-6">
                  <label for="field-position" class="form-label">Позиция</label>
                  <input type="number" id="field-position" class="form-control"
                         min="0" value="0" />
                </div>
              </div>

              <div class="form-check form-switch mt-3">
                <input type="checkbox" class="form-check-input"
                       id="field-isActive" checked />
                <label class="form-check-label" for="field-isActive">
                  Активен
                </label>
              </div>

              <div id="form-error" class="alert alert-danger d-none mt-3 mb-0"></div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                Отмена
              </button>
              <button type="submit" id="save-btn" class="btn btn-primary">
                Сохранить
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;
}

// ============================================================
// Загрузка и рендер
// ============================================================

async function loadTypes() {
  const container = document.getElementById('list-container');
  container.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border" role="status"></div>
    </div>
  `;

  try {
    // Загружаем все, включая неактивные — это админка
    state.types = await apiGet('/organizations/types?includeInactive=true');
    renderList();
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger m-3">${escapeHtml(e.message)}</div>
    `;
  }
}

function renderList() {
  const container = document.getElementById('list-container');

  if (!state.types.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-5">
        <i class="bi bi-inbox fs-1"></i>
        <p class="mt-2">Типов пока нет</p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <table class="table table-hover align-middle mb-0">
      <thead>
        <tr>
          <th style="width: 80px;">Позиция</th>
          <th>Название</th>
          <th>Имя</th>
          <th>Уровень</th>
          <th>Используется</th>
          <th>Статус</th>
          <th class="text-end">Действия</th>
        </tr>
      </thead>
      <tbody>
        ${state.types.map(renderRow).join('')}
      </tbody>
    </table>
  `;

  container.querySelectorAll('[data-action="edit"]').forEach((btn) => {
    btn.addEventListener('click', () => openModal(btn.dataset.id));
  });
  container.querySelectorAll('[data-action="delete"]').forEach((btn) => {
    btn.addEventListener('click', () => onDelete(btn.dataset.id));
  });
}

function renderRow(t) {
  const unitsCount = t._count?.units ?? 0;

  const statusBadge = t.isActive
    ? '<span class="badge text-bg-success">Активен</span>'
    : '<span class="badge text-bg-secondary">Отключён</span>';

  const systemBadge = t.isSystem
    ? '<span class="badge text-bg-info ms-1" style="font-size:10px;">системный</span>'
    : '';

  const levelText =
    t.defaultLevel !== null && t.defaultLevel !== undefined
      ? `<span class="badge text-bg-light">${t.defaultLevel}</span>`
      : '<span class="text-muted">—</span>';

  return `
    <tr>
      <td><span class="badge text-bg-light">${t.position}</span></td>
      <td>
        <div class="fw-medium">
          ${escapeHtml(t.displayName)} ${systemBadge}
        </div>
        ${
          t.description
            ? `<div class="text-muted small">${escapeHtml(truncate(t.description, 80))}</div>`
            : ''
        }
      </td>
      <td><code>${escapeHtml(t.name)}</code></td>
      <td>${levelText}</td>
      <td>
        ${
          unitsCount > 0
            ? `<span class="text-muted">${unitsCount}</span>`
            : '<span class="text-muted">—</span>'
        }
      </td>
      <td>${statusBadge}</td>
      <td class="text-end">
        <button type="button" class="btn btn-sm btn-outline-secondary"
                data-action="edit" data-id="${t.id}" title="Редактировать">
          <i class="bi bi-pencil"></i>
        </button>
        <button type="button" class="btn btn-sm btn-outline-danger"
                data-action="delete" data-id="${t.id}"
                title="Удалить"
                ${t.isSystem || unitsCount > 0 ? 'disabled' : ''}>
          <i class="bi bi-trash"></i>
        </button>
      </td>
    </tr>
  `;
}

// ============================================================
// Модалка
// ============================================================

function bindToolbar() {
  document.getElementById('create-btn').addEventListener('click', () => openModal(null));

  const form = document.getElementById('type-form');
  const saveBtn = document.getElementById('save-btn');
  form.addEventListener(
    'submit',
    withLoading(saveBtn, async (e) => {
      e.preventDefault();
      await onSave();
    }),
  );
}

function initModal() {
  state.modal = new Modal(document.getElementById('type-modal'));
}

function openModal(id) {
  state.editingId = id;

  const titleEl = document.getElementById('modal-title');
  const displayNameInput = document.getElementById('field-displayName');
  const nameInput = document.getElementById('field-name');
  const descInput = document.getElementById('field-description');
  const levelInput = document.getElementById('field-defaultLevel');
  const posInput = document.getElementById('field-position');
  const activeInput = document.getElementById('field-isActive');
  const errorBox = document.getElementById('form-error');

  errorBox.classList.add('d-none');

  if (id) {
    const t = state.types.find((x) => x.id === id);
    if (!t) return;

    titleEl.textContent = 'Редактирование типа';
    displayNameInput.value = t.displayName;
    nameInput.value = t.name;
    nameInput.disabled = true; // name менять нельзя
    descInput.value = t.description ?? '';
    levelInput.value = t.defaultLevel ?? '';
    posInput.value = t.position;
    activeInput.checked = t.isActive;
  } else {
    titleEl.textContent = 'Новый тип';
    displayNameInput.value = '';
    nameInput.value = '';
    nameInput.disabled = false;
    descInput.value = '';
    // Автоматическая позиция — после последнего
    const maxPos = state.types.reduce((max, x) => Math.max(max, x.position), 0);
    posInput.value = maxPos + 10;
    levelInput.value = '';
    activeInput.checked = true;
  }

  state.modal.show();

  document.getElementById('type-modal').addEventListener(
    'shown.bs.modal',
    () => {
      displayNameInput.focus();
    },
    { once: true },
  );
}

async function onSave() {
  const errorBox = document.getElementById('form-error');
  errorBox.classList.add('d-none');

  const displayName = document.getElementById('field-displayName').value.trim();
  const name = document.getElementById('field-name').value.trim();
  const description = document.getElementById('field-description').value.trim();
  const levelRaw = document.getElementById('field-defaultLevel').value.trim();
  const defaultLevel = levelRaw === '' ? null : parseInt(levelRaw, 10);
  const position = parseInt(document.getElementById('field-position').value, 10);
  const isActive = document.getElementById('field-isActive').checked;

  if (!displayName) {
    return showModalError(errorBox, 'Заполните название');
  }

  if (!state.editingId) {
    if (!name) {
      return showModalError(errorBox, 'Заполните имя');
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) {
      return showModalError(
        errorBox,
        'Имя может содержать только строчные латинские буквы, цифры и дефисы',
      );
    }
  }

  const payload = {
    displayName,
    description: description || undefined,
    defaultLevel,
    position: isNaN(position) ? 0 : position,
    isActive,
  };

  if (!state.editingId) {
    payload.name = name;
  }

  try {
    if (state.editingId) {
      await apiPatch(`/organizations/types/${state.editingId}`, payload);
      toast('Тип обновлён', 'success');
    } else {
      await apiPost('/organizations/types', payload);
      toast('Тип создан', 'success');
    }
    state.modal.hide();
    await loadTypes();
  } catch (e) {
    showModalError(errorBox, e.message || 'Не удалось сохранить');
  }
}

function showModalError(box, message) {
  box.textContent = message;
  box.classList.remove('d-none');
}

// ============================================================
// Удаление
// ============================================================

async function onDelete(id) {
  const t = state.types.find((x) => x.id === id);
  if (!t) return;

  if (t.isSystem) {
    toast('Системный тип нельзя удалить', 'error');
    return;
  }
  if (t._count?.units > 0) {
    toast(`Тип используется в ${t._count.units} подразделениях`, 'error');
    return;
  }

  const ok = await confirmDialog({
    title: 'Удаление типа',
    message: `Удалить тип «${t.displayName}»?`,
    confirmText: 'Удалить',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(`/organizations/types/${id}`);
    toast('Тип удалён', 'success');
    await loadTypes();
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
