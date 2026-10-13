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
  statuses: [],
  editingId: null,
  modal: null,
};

(async function init() {
  try {
    await requirePermission('tickets.statuses.manage');

    renderLayout({
      title: 'Статусы заявок',
      activeMenu: 'tickets-statuses',
      contentHtml: renderShell(),
    });

    bindToolbar();
    initModal();
    await loadStatuses();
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
        <li class="breadcrumb-item active">Статусы</li>
      </ol>
    </nav>

    <div class="card">
      <div class="card-header d-flex justify-content-between align-items-center">
        <h5 class="card-title mb-0">
          <i class="bi bi-list-check me-2"></i> Статусы заявок
        </h5>
        <button type="button" id="create-btn" class="btn btn-primary btn-sm">
          <i class="bi bi-plus-lg me-1"></i> Новый статус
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
    <div class="modal fade" id="status-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog">
        <div class="modal-content">
          <form id="status-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title" id="modal-title">Статус</h5>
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

              <div class="mb-3">
                <label for="field-position" class="form-label">Позиция</label>
                <input type="number" id="field-position" class="form-control"
                       min="0" value="0" />
                <div class="form-text">Меньше — выше в списке.</div>
              </div>

              <div class="form-check form-switch mb-2">
                <input type="checkbox" class="form-check-input"
                       id="field-isActive" checked />
                <label class="form-check-label" for="field-isActive">
                  Активен
                </label>
              </div>

              <div class="form-check form-switch">
                <input type="checkbox" class="form-check-input"
                       id="field-isFinal" />
                <label class="form-check-label" for="field-isFinal">
                  Финальный статус
                </label>
                <div class="form-text">
                  Заявка в финальном статусе считается закрытой: SLA останавливается,
                  <code>closedAt</code> фиксируется. Примеры: «Решена», «Закрыта», «Отклонена».
                </div>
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

  const form = document.getElementById('status-form');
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
  state.modal = new Modal(document.getElementById('status-modal'));
}

// ============================================================
// Загрузка и рендер
// ============================================================

async function loadStatuses() {
  const container = document.getElementById('list-container');
  container.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border" role="status"></div>
    </div>
  `;

  try {
    state.statuses = await apiGet('/tickets/admin/statuses?includeInactive=true');
    renderList();
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger m-3">${escapeHtml(e.message)}</div>
    `;
  }
}

function renderList() {
  const container = document.getElementById('list-container');

  if (!state.statuses.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-5">
        <i class="bi bi-inbox fs-1"></i>
        <p class="mt-2">Статусов пока нет</p>
      </div>
    `;
    return;
  }

  const sorted = [...state.statuses].sort(
    (a, b) => a.position - b.position || a.displayName.localeCompare(b.displayName),
  );

  container.innerHTML = `
    <table class="table table-hover align-middle mb-0">
      <thead>
        <tr>
          <th style="width: 80px;">Позиция</th>
          <th>Название</th>
          <th>Имя</th>
          <th>Заявок</th>
          <th>Финальный</th>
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

function renderRow(s) {
  const ticketsCount = s._count?.tickets ?? 0;

  const statusBadge = s.isActive
    ? '<span class="badge text-bg-success">Активен</span>'
    : '<span class="badge text-bg-secondary">Отключён</span>';

  const finalBadge = s.isFinal
    ? '<span class="badge text-bg-dark">финальный</span>'
    : '<span class="text-muted">—</span>';

  const systemBadge = s.isSystem
    ? '<span class="badge text-bg-info ms-1" style="font-size:10px;">системный</span>'
    : '';

  return `
    <tr>
      <td><span class="badge text-bg-light">${s.position}</span></td>
      <td>
        <div class="fw-medium">
          ${escapeHtml(s.displayName)} ${systemBadge}
        </div>
        ${
          s.description
            ? `<div class="text-muted small">${escapeHtml(truncate(s.description, 80))}</div>`
            : ''
        }
      </td>
      <td><code>${escapeHtml(s.name)}</code></td>
      <td>${ticketsCount > 0 ? ticketsCount : '<span class="text-muted">—</span>'}</td>
      <td>${finalBadge}</td>
      <td>${statusBadge}</td>
      <td class="text-end">
        <button type="button" class="btn btn-sm btn-outline-secondary"
                data-action="edit" data-id="${s.id}" title="Редактировать">
          <i class="bi bi-pencil"></i>
        </button>
        <button type="button" class="btn btn-sm btn-outline-danger"
                data-action="delete" data-id="${s.id}"
                title="Удалить"
                ${s.isSystem || ticketsCount > 0 ? 'disabled' : ''}>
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
  const posInput = document.getElementById('field-position');
  const activeInput = document.getElementById('field-isActive');
  const finalInput = document.getElementById('field-isFinal');
  const errorBox = document.getElementById('form-error');

  errorBox.classList.add('d-none');

  if (id) {
    const s = state.statuses.find((x) => x.id === id);
    if (!s) return;

    titleEl.textContent = 'Редактирование статуса';
    displayNameInput.value = s.displayName;
    nameInput.value = s.name;
    nameInput.disabled = true;
    descInput.value = s.description ?? '';
    posInput.value = s.position;
    activeInput.checked = s.isActive;
    finalInput.checked = s.isFinal;
  } else {
    titleEl.textContent = 'Новый статус';
    displayNameInput.value = '';
    nameInput.value = '';
    nameInput.disabled = false;
    descInput.value = '';
    const maxPos = state.statuses.reduce((max, s) => Math.max(max, s.position), 0);
    posInput.value = maxPos + 10;
    activeInput.checked = true;
    finalInput.checked = false;
  }

  state.modal.show();

  document.getElementById('status-modal').addEventListener(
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
  const position = parseInt(document.getElementById('field-position').value, 10);
  const isActive = document.getElementById('field-isActive').checked;
  const isFinal = document.getElementById('field-isFinal').checked;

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
    position: isNaN(position) ? 0 : position,
    isActive,
    isFinal,
  };

  if (!state.editingId) {
    payload.name = name;
  }

  try {
    if (state.editingId) {
      await apiPatch(`/tickets/admin/statuses/${state.editingId}`, payload);
      toast('Статус обновлён', 'success');
    } else {
      await apiPost('/tickets/admin/statuses', payload);
      toast('Статус создан', 'success');
    }
    state.modal.hide();
    await loadStatuses();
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
  const s = state.statuses.find((x) => x.id === id);
  if (!s) return;

  if (s.isSystem) {
    toast('Системный статус нельзя удалить', 'error');
    return;
  }
  if (s._count?.tickets > 0) {
    toast(`Статус используется в ${s._count.tickets} заявках`, 'error');
    return;
  }

  const ok = await confirmDialog({
    title: 'Удаление статуса',
    message: `Удалить статус «${s.displayName}»?`,
    confirmText: 'Удалить',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(`/tickets/admin/statuses/${id}`);
    toast('Статус удалён', 'success');
    await loadStatuses();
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
