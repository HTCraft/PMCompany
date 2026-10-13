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
  priorities: [],
  editingId: null,
  modal: null,
};

(async function init() {
  try {
    await requirePermission('tickets.priorities.manage');

    renderLayout({
      title: 'Приоритеты заявок',
      activeMenu: 'tickets-priorities',
      contentHtml: renderShell(),
    });

    bindToolbar();
    initModal();
    await loadPriorities();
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
        <li class="breadcrumb-item"><a href="/tickets.html">Заявки</a></li>
        <li class="breadcrumb-item active">Приоритеты</li>
      </ol>
    </nav>

    <div class="card">
      <div class="card-header d-flex justify-content-between align-items-center">
        <h5 class="card-title mb-0">
          <i class="bi bi-flag me-2"></i> Приоритеты заявок
        </h5>
        <button type="button" id="create-btn" class="btn btn-primary btn-sm">
          <i class="bi bi-plus-lg me-1"></i> Новый приоритет
        </button>
      </div>

      <div class="card-body p-0" id="list-container">
        <div class="text-center text-muted py-5">
          <div class="spinner-border" role="status"></div>
        </div>
      </div>
    </div>

    ${renderModal()}
  `;
}

function renderModal() {
  return `
    <div class="modal fade" id="priority-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog">
        <div class="modal-content">
          <form id="priority-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title" id="modal-title">Приоритет</h5>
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

              <div class="row g-3 mb-3">
                <div class="col-md-6">
                  <label for="field-responseHours" class="form-label">
                    Реакция (часов) <span class="text-danger">*</span>
                  </label>
                  <input type="number" id="field-responseHours" class="form-control"
                         min="1" required />
                  <div class="form-text">Срок первой реакции.</div>
                </div>
                <div class="col-md-6">
                  <label for="field-resolutionHours" class="form-label">
                    Решение (часов) <span class="text-danger">*</span>
                  </label>
                  <input type="number" id="field-resolutionHours" class="form-control"
                         min="1" required />
                  <div class="form-text">Срок полного решения.</div>
                </div>
              </div>

              <div class="row g-3 mb-3">
                <div class="col-md-6">
                  <label for="field-color" class="form-label">Цвет бейджа</label>
                  <div class="input-group">
                    <input type="color" id="field-color" class="form-control form-control-color"
                           value="#0d6efd" />
                    <input type="text" id="field-color-text" class="form-control"
                           maxlength="20" placeholder="#0d6efd" />
                  </div>
                  <div class="form-text">HEX-цвет, например #dc3545.</div>
                </div>
                <div class="col-md-6">
                  <label for="field-position" class="form-label">Позиция</label>
                  <input type="number" id="field-position" class="form-control"
                         min="0" value="0" />
                  <div class="form-text">Меньше — выше в списке.</div>
                </div>
              </div>

              <div class="form-check form-switch">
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
// Привязка
// ============================================================

function bindToolbar() {
  document.getElementById('create-btn').addEventListener('click', () => openModal(null));

  const form = document.getElementById('priority-form');
  const saveBtn = document.getElementById('save-btn');
  form.addEventListener(
    'submit',
    withLoading(saveBtn, async (e) => {
      e.preventDefault();
      await onSave();
    }),
  );

  // Синхронизация color <-> color-text
  const colorPicker = document.getElementById('field-color');
  const colorText = document.getElementById('field-color-text');

  colorPicker.addEventListener('input', () => {
    colorText.value = colorPicker.value;
  });

  colorText.addEventListener('input', () => {
    const v = colorText.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) {
      colorPicker.value = v;
    }
  });
}

function initModal() {
  state.modal = new Modal(document.getElementById('priority-modal'));
}

// ============================================================
// Загрузка и рендер
// ============================================================

async function loadPriorities() {
  const container = document.getElementById('list-container');
  container.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border" role="status"></div>
    </div>
  `;

  try {
    state.priorities = await apiGet(
      '/tickets/admin/priorities?includeInactive=true',
    );
    renderList();
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger m-3">${escapeHtml(e.message)}</div>
    `;
  }
}

function renderList() {
  const container = document.getElementById('list-container');

  if (!state.priorities.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-5">
        <i class="bi bi-inbox fs-1"></i>
        <p class="mt-2">Приоритетов пока нет</p>
      </div>
    `;
    return;
  }

  const sorted = [...state.priorities].sort(
    (a, b) => a.position - b.position || a.displayName.localeCompare(b.displayName),
  );

  container.innerHTML = `
    <table class="table table-hover align-middle mb-0">
      <thead>
        <tr>
          <th style="width: 80px;">Позиция</th>
          <th>Название</th>
          <th>SLA (реакция / решение)</th>
          <th>Заявок</th>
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
    btn.addEventListener('click', () => openModal(btn.dataset.id));
  });
  container.querySelectorAll('[data-action="delete"]').forEach((btn) => {
    btn.addEventListener('click', () => onDelete(btn.dataset.id));
  });
}

function renderRow(p) {
  const ticketsCount = p._count?.tickets ?? 0;

  const statusBadge = p.isActive
    ? '<span class="badge text-bg-success">Активен</span>'
    : '<span class="badge text-bg-secondary">Отключён</span>';

  const systemBadge = p.isSystem
    ? '<span class="badge text-bg-info ms-1" style="font-size:10px;">системный</span>'
    : '';

  return `
    <tr>
      <td><span class="badge text-bg-light">${p.position}</span></td>
      <td>
        <div class="d-flex align-items-center gap-2">
          <span class="badge" style="background-color: ${escapeHtml(p.color)};">&nbsp;</span>
          <span class="fw-medium">${escapeHtml(p.displayName)}</span>
          ${systemBadge}
        </div>
        ${
          p.description
            ? `<div class="text-muted small">${escapeHtml(truncate(p.description, 80))}</div>`
            : ''
        }
      </td>
      <td class="small">
        <span class="text-muted">Реакция:</span> <strong>${p.responseHours}ч</strong> ·
        <span class="text-muted">Решение:</span> <strong>${p.resolutionHours}ч</strong>
      </td>
      <td>${ticketsCount > 0 ? ticketsCount : '<span class="text-muted">—</span>'}</td>
      <td>${statusBadge}</td>
      <td class="text-end">
        <button type="button" class="btn btn-sm btn-outline-secondary"
                data-action="edit" data-id="${p.id}" title="Редактировать">
          <i class="bi bi-pencil"></i>
        </button>
        <button type="button" class="btn btn-sm btn-outline-danger"
                data-action="delete" data-id="${p.id}"
                title="Удалить"
                ${p.isSystem || ticketsCount > 0 ? 'disabled' : ''}>
          <i class="bi bi-trash"></i>
        </button>
      </td>
    </tr>
  `;
}

// ============================================================
// Модалка
// ============================================================

function openModal(id) {
  state.editingId = id;

  const titleEl = document.getElementById('modal-title');
  const displayNameInput = document.getElementById('field-displayName');
  const nameInput = document.getElementById('field-name');
  const descInput = document.getElementById('field-description');
  const responseInput = document.getElementById('field-responseHours');
  const resolutionInput = document.getElementById('field-resolutionHours');
  const colorPicker = document.getElementById('field-color');
  const colorText = document.getElementById('field-color-text');
  const posInput = document.getElementById('field-position');
  const activeInput = document.getElementById('field-isActive');
  const errorBox = document.getElementById('form-error');

  errorBox.classList.add('d-none');

  if (id) {
    const p = state.priorities.find((x) => x.id === id);
    if (!p) return;

    titleEl.textContent = 'Редактирование приоритета';
    displayNameInput.value = p.displayName;
    nameInput.value = p.name;
    nameInput.disabled = true;
    descInput.value = p.description ?? '';
    responseInput.value = p.responseHours;
    resolutionInput.value = p.resolutionHours;
    colorPicker.value = p.color;
    colorText.value = p.color;
    posInput.value = p.position;
    activeInput.checked = p.isActive;
  } else {
    titleEl.textContent = 'Новый приоритет';
    displayNameInput.value = '';
    nameInput.value = '';
    nameInput.disabled = false;
    descInput.value = '';
    responseInput.value = 8;
    resolutionInput.value = 48;
    colorPicker.value = '#0d6efd';
    colorText.value = '#0d6efd';
    const maxPos = state.priorities.reduce((max, p) => Math.max(max, p.position), 0);
    posInput.value = maxPos + 10;
    activeInput.checked = true;
  }

  state.modal.show();

  document.getElementById('priority-modal').addEventListener(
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
  const responseHours = parseInt(
    document.getElementById('field-responseHours').value,
    10,
  );
  const resolutionHours = parseInt(
    document.getElementById('field-resolutionHours').value,
    10,
  );
  const color = document.getElementById('field-color-text').value.trim() || '#0d6efd';
  const position = parseInt(document.getElementById('field-position').value, 10);
  const isActive = document.getElementById('field-isActive').checked;

  if (!displayName) {
    return showModalError(errorBox, 'Заполните название');
  }
  if (!responseHours || responseHours < 1) {
    return showModalError(errorBox, 'Срок реакции должен быть больше 0');
  }
  if (!resolutionHours || resolutionHours < 1) {
    return showModalError(errorBox, 'Срок решения должен быть больше 0');
  }
  if (resolutionHours < responseHours) {
    return showModalError(
      errorBox,
      'Срок решения не может быть меньше срока реакции',
    );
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
    responseHours,
    resolutionHours,
    color,
    position: isNaN(position) ? 0 : position,
    isActive,
  };

  if (!state.editingId) {
    payload.name = name;
  }

  try {
    if (state.editingId) {
      await apiPatch(`/tickets/admin/priorities/${state.editingId}`, payload);
      toast('Приоритет обновлён', 'success');
    } else {
      await apiPost('/tickets/admin/priorities', payload);
      toast('Приоритет создан', 'success');
    }
    state.modal.hide();
    await loadPriorities();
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
  const p = state.priorities.find((x) => x.id === id);
  if (!p) return;

  if (p.isSystem) {
    toast('Системный приоритет нельзя удалить', 'error');
    return;
  }
  if (p._count?.tickets > 0) {
    toast(`Приоритет используется в ${p._count.tickets} заявках`, 'error');
    return;
  }

  const ok = await confirmDialog({
    title: 'Удаление приоритета',
    message: `Удалить приоритет «${p.displayName}»?`,
    confirmText: 'Удалить',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(`/tickets/admin/priorities/${id}`);
    toast('Приоритет удалён', 'success');
    await loadPriorities();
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
