import {
  apiGet,
  apiPost,
  apiPatch,
  apiDelete,
  apiFetch,
} from '../lib/api.js';
import { requireAuth } from '../lib/guard.js';
import { toast, withLoading } from '../lib/ui.js';
import { renderLayout } from '../lib/layout.js';
import { initDropdowns } from '../lib/dropdown-init.js';
import { confirmDialog } from '../lib/confirm.js';
import { renderMarkdown } from '../lib/markdown.js';
import { formatPrice, escapeHtml } from '../lib/format.js';

const state = {
  id: null,         // null = создание, иначе редактирование
  listing: null,    // текущее объявление (при редактировании)
  categories: [],
  images: [],       // загруженные изображения
  uploading: false,
};

(async function init() {
  try {
    await requireAuth();

    const params = new URLSearchParams(window.location.search);
    state.id = params.get('id');

    // Загружаем категории параллельно с объявлением
    const tasks = [apiGet('/classifieds/categories')];
    if (state.id) {
      tasks.push(apiGet(`/classifieds/my/${state.id}`));
    }

    const [categories, listing] = await Promise.all(tasks);
    state.categories = categories;
    if (listing) {
      state.listing = listing;
      state.images = listing.images ?? [];
    }

    const title = state.id ? 'Редактирование объявления' : 'Новое объявление';
    renderLayout({
      title,
      activeMenu: 'my-listings',
      contentHtml: renderForm(),
    });

    bindForm();
    bindPreviewToggle();
    bindImageUpload();
    renderImageGallery();

    // Если редактируем — показываем статус и кнопки действий
    if (state.id) {
      renderStatusSection();
    }
  } catch (e) {
    console.error(e);
    if (e.message?.includes('403') || e.message?.includes('не ваше')) {
      window.location.href = '/my-listings.html';
    }
  }
})();

// ============================================================
// Разметка
// ============================================================

function renderForm() {
  const listing = state.listing ?? {};
  const categoryOptions = state.categories
    .map(
      (c) =>
        `<option value="${escapeHtml(c.id)}" ${
          listing.categoryId === c.id ? 'selected' : ''
        }>${escapeHtml(c.title)}</option>`,
    )
    .join('');

  const statusSection = state.id
    ? '<div id="status-section" class="mb-3"></div>'
    : '';

  return `
    <form id="listing-form" novalidate>
      ${statusSection}

      <div class="row g-4">
        <!-- Основная информация -->
        <div class="col-lg-8">
          <div class="card">
            <div class="card-body">
              <div class="row g-3">
                <div class="col-md-6">
                  <label for="categoryId" class="form-label">
                    Категория <span class="text-danger">*</span>
                  </label>
                  <select id="categoryId" class="form-select" required>
                    <option value="">— Выберите —</option>
                    ${categoryOptions}
                  </select>
                </div>

                <div class="col-md-6">
                  <label for="location" class="form-label">Локация</label>
                  <input type="text" id="location" class="form-control"
                         maxlength="300"
                         placeholder="Город, район"
                         value="${escapeHtml(listing.location ?? '')}" />
                </div>

                <div class="col-12">
                  <label for="title" class="form-label">
                    Заголовок <span class="text-danger">*</span>
                  </label>
                  <input type="text" id="title" class="form-control"
                         maxlength="200" required
                         placeholder="Кратко опишите, что вы предлагаете"
                         value="${escapeHtml(listing.title ?? '')}" />
                </div>

                <div class="col-12">
                  <div class="d-flex justify-content-between align-items-center mb-2">
                    <label for="description" class="form-label mb-0">
                      Описание <span class="text-danger">*</span>
                    </label>
                    <ul class="nav nav-pills nav-sm" id="editor-tabs">
                      <li class="nav-item">
                        <button type="button" class="nav-link active" data-tab="edit">Редактор</button>
                      </li>
                      <li class="nav-item">
                        <button type="button" class="nav-link" data-tab="preview">Предпросмотр</button>
                      </li>
                    </ul>
                  </div>

                  <div id="tab-edit">
                    <textarea id="description" class="form-control font-monospace"
                              rows="12" required
                              placeholder="Подробное описание. Поддерживается Markdown.">${escapeHtml(listing.description ?? '')}</textarea>
                    <div class="form-text">
                      Поддерживается <a href="https://www.markdownguide.org/cheat-sheet/" target="_blank" rel="noopener">Markdown</a>:
                      заголовки, списки, ссылки, код.
                    </div>
                  </div>

                  <div id="tab-preview" class="d-none">
                    <div class="border rounded p-3 markdown-content" id="preview-content"
                         style="min-height: 200px; background: var(--bs-body-bg);"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Изображения -->
          <div class="card mt-4">
            <div class="card-header">
              <h5 class="card-title mb-0">
                <i class="bi bi-images me-2"></i> Изображения
              </h5>
            </div>
            <div class="card-body">
              <div id="image-gallery" class="row g-2 mb-3"></div>

              <div id="drop-zone" class="border border-2 border-dashed rounded p-4 text-center"
                   style="cursor: pointer;">
                <i class="bi bi-cloud-upload fs-1 text-muted"></i>
                <p class="mb-1 mt-2">Нажмите или перетащите файлы сюда</p>
                <p class="text-muted small mb-0">
                  JPG, PNG, WebP, GIF. До 5 МБ. Максимум 10 изображений.
                </p>
                <input type="file" id="file-input" class="d-none"
                       accept="image/jpeg,image/png,image/webp,image/gif" multiple />
              </div>

              <div id="upload-progress" class="mt-2 d-none">
                <div class="progress">
                  <div class="progress-bar progress-bar-striped progress-bar-animated"
                       style="width: 100%"></div>
                </div>
                <p class="text-muted small text-center mt-1 mb-0">Загрузка...</p>
              </div>
            </div>
          </div>
        </div>

        <!-- Правая колонка -->
        <div class="col-lg-4">
          <!-- Цена -->
          <div class="card mb-3">
            <div class="card-header">
              <h5 class="card-title mb-0">Цена</h5>
            </div>
            <div class="card-body">
              <div class="row g-2">
                <div class="col-8">
                  <label for="price" class="form-label">Сумма</label>
                  <input type="number" id="price" class="form-control"
                         min="0" step="0.01" placeholder="Оставьте пустым для «Договорная»"
                         value="${listing.price ?? ''}" />
                </div>
                <div class="col-4">
                  <label for="currency" class="form-label">Валюта</label>
                  <select id="currency" class="form-select">
                    <option value="RUB" ${listing.currency === 'RUB' || !listing.currency ? 'selected' : ''}>₽</option>
                    <option value="USD" ${listing.currency === 'USD' ? 'selected' : ''}>$</option>
                    <option value="EUR" ${listing.currency === 'EUR' ? 'selected' : ''}>€</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          <!-- Контакты -->
          <div class="card mb-3">
            <div class="card-header">
              <h5 class="card-title mb-0">Контакты</h5>
            </div>
            <div class="card-body">
              <div class="mb-3">
                <label for="contactPhone" class="form-label">Телефон</label>
                <input type="text" id="contactPhone" class="form-control"
                       maxlength="30" placeholder="+7 999 123-45-67"
                       value="${escapeHtml(listing.contactPhone ?? '')}" />
                <div class="form-text">
                  Оставьте пустым, чтобы использовать телефон из профиля.
                </div>
              </div>
              <div class="mb-0">
                <label for="contactEmail" class="form-label">Email</label>
                <input type="email" id="contactEmail" class="form-control"
                       maxlength="200"
                       value="${escapeHtml(listing.contactEmail ?? '')}" />
                <div class="form-text">
                  Оставьте пустым, чтобы использовать email из профиля.
                </div>
              </div>
            </div>
          </div>

          <!-- Кнопки -->
          <div class="card">
            <div class="card-body d-grid gap-2">
              <button type="submit" id="save-btn" class="btn btn-primary">
                <i class="bi bi-check-lg me-1"></i>
                ${state.id ? 'Сохранить' : 'Создать черновик'}
              </button>
              <a href="/my-listings.html" class="btn btn-outline-secondary">
                Отмена
              </a>
            </div>
          </div>
        </div>
      </div>
    </form>
  `;
}

// ============================================================
// Привязка формы
// ============================================================

function bindForm() {
  const form = document.getElementById('listing-form');
  const saveBtn = document.getElementById('save-btn');

  form.addEventListener(
    'submit',
    withLoading(saveBtn, async (e) => {
      e.preventDefault();
      await onSave();
    }),
  );
}

async function onSave() {
  const payload = {
    categoryId: document.getElementById('categoryId').value,
    title: document.getElementById('title').value.trim(),
    description: document.getElementById('description').value.trim(),
    location: document.getElementById('location').value.trim() || undefined,
    price: readPrice(),
    currency: document.getElementById('currency').value,
    contactPhone: document.getElementById('contactPhone').value.trim() || undefined,
    contactEmail: document.getElementById('contactEmail').value.trim() || undefined,
  };

  if (!payload.categoryId) {
    toast('Выберите категорию', 'error');
    return;
  }
  if (!payload.title || payload.title.length < 3) {
    toast('Заголовок должен быть не короче 3 символов', 'error');
    return;
  }
  if (!payload.description) {
    toast('Добавьте описание', 'error');
    return;
  }

  try {
    if (state.id) {
      const updated = await apiPatch(`/classifieds/my/${state.id}`, payload);
      state.listing = updated;
      toast('Объявление сохранено', 'success');
      // Перерисовываем статус-секцию
      renderStatusSection();
    } else {
      const created = await apiPost('/classifieds/my', payload);
      toast('Черновик создан. Теперь можно добавить изображения.', 'success');
      // Перенаправляем на страницу редактирования с id
      window.location.href = `/my-listings-edit.html?id=${created.id}`;
    }
  } catch (e) {
    toast(e.message || 'Не удалось сохранить', 'error');
  }
}

function readPrice() {
  const value = document.getElementById('price').value.trim();
  if (!value) return undefined;
  const num = Number(value);
  if (isNaN(num) || num < 0) return undefined;
  return num;
}

// ============================================================
// Предпросмотр Markdown
// ============================================================

function bindPreviewToggle() {
  const tabs = document.querySelectorAll('#editor-tabs [data-tab]');
  const editTab = document.getElementById('tab-edit');
  const previewTab = document.getElementById('tab-preview');
  const contentInput = document.getElementById('description');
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

// ============================================================
// Статус и действия (для редактирования)
// ============================================================

function renderStatusSection() {
  const section = document.getElementById('status-section');
  if (!section || !state.listing) return;

  const status = state.listing.status;
  const statusMap = {
    DRAFT: { label: 'Черновик', cls: 'text-bg-secondary' },
    PENDING: { label: 'На проверке', cls: 'text-bg-warning' },
    PUBLISHED: { label: 'Опубликовано', cls: 'text-bg-success' },
    REJECTED: { label: 'Отклонено', cls: 'text-bg-danger' },
    SOLD: { label: 'Продано', cls: 'text-bg-info' },
    ARCHIVED: { label: 'В архиве', cls: 'text-bg-dark' },
  };
  const s = statusMap[status] ?? { label: status, cls: 'text-bg-light' };

  let actionsHtml = '';

  if (status === 'DRAFT' || status === 'REJECTED') {
    actionsHtml = `
      <button type="button" id="submit-btn" class="btn btn-primary btn-sm">
        <i class="bi bi-send me-1"></i> Отправить на модерацию
      </button>
    `;
  } else if (status === 'PUBLISHED') {
    actionsHtml = `
      <a href="/classifieds-listing.html?slug=${encodeURIComponent(state.listing.slug)}"
         target="_blank" class="btn btn-outline-primary btn-sm">
        <i class="bi bi-eye me-1"></i> Посмотреть
      </a>
      <button type="button" id="sold-btn" class="btn btn-success btn-sm">
        <i class="bi bi-check-lg me-1"></i> Пометить проданным
      </button>
    `;
  }

  section.innerHTML = `
    <div class="alert alert-light border d-flex align-items-center flex-wrap gap-2 mb-0">
      <span class="badge ${s.cls}">${s.label}</span>
      ${
        status === 'REJECTED' && state.listing.moderationNote
          ? `<span class="text-muted small">Причина: ${escapeHtml(state.listing.moderationNote)}</span>`
          : ''
      }
      <div class="ms-auto d-flex gap-2">
        ${actionsHtml}
      </div>
    </div>
  `;

  // Привязываем действия
  const submitBtn = document.getElementById('submit-btn');
  if (submitBtn) {
    submitBtn.addEventListener('click', () => onStatusAction('submit'));
  }
  const soldBtn = document.getElementById('sold-btn');
  if (soldBtn) {
    soldBtn.addEventListener('click', () => onStatusAction('sold'));
  }
}

async function onStatusAction(action) {
  const messages = {
    submit: 'Отправить объявление на модерацию? После этого редактировать заголовок будет нельзя.',
    sold: 'Пометить объявление как проданное?',
  };

  const ok = await confirmDialog({
    title: 'Подтверждение',
    message: messages[action],
    confirmText: 'Да',
    variant: 'primary',
  });
  if (!ok) return;

  try {
    const updated = await apiPost(`/classifieds/my/${state.id}/${action}`, {});
    state.listing = { ...state.listing, ...updated };
    toast('Готово', 'success');
    renderStatusSection();
  } catch (e) {
    toast(e.message || 'Не удалось выполнить', 'error');
  }
}

// ============================================================
// Загрузка изображений
// ============================================================

function bindImageUpload() {
  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('file-input');

  dropZone.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', () => {
    if (fileInput.files.length) {
      handleFiles(Array.from(fileInput.files));
      fileInput.value = '';
    }
  });

  // Drag-n-drop
  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('border-primary', 'bg-body-secondary');
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('border-primary', 'bg-body-secondary');
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('border-primary', 'bg-body-secondary');
    const files = Array.from(e.dataTransfer.files);
    if (files.length) handleFiles(files);
  });
}

async function handleFiles(files) {
  if (!state.id) {
    toast('Сначала сохраните черновик', 'error');
    return;
  }

  const remaining = 10 - state.images.length;
  if (remaining <= 0) {
    toast('Достигнут лимит изображений (10)', 'error');
    return;
  }

  const allowed = files.slice(0, remaining);

  for (const file of allowed) {
    if (!file.type.startsWith('image/')) {
      toast(`Файл "${file.name}" не является изображением`, 'error');
      continue;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast(`Файл "${file.name}" больше 5 МБ`, 'error');
      continue;
    }
    await uploadOne(file);
  }
}

async function uploadOne(file) {
  const progress = document.getElementById('upload-progress');
  progress.classList.remove('d-none');
  state.uploading = true;

  try {
    const formData = new FormData();
    formData.append('file', file);

    const res = await apiFetch(`/classifieds/my/${state.id}/images`, {
      method: 'POST',
      body: formData,
    });

    if (!res.ok) {
      const text = await res.text();
      let msg = `Ошибка ${res.status}`;
      try {
        const data = JSON.parse(text);
        msg = data.message || msg;
      } catch {
        // игнорируем
      }
      throw new Error(msg);
    }

    const image = await res.json();
    state.images.push(image);
    renderImageGallery();
  } catch (e) {
    toast(e.message || 'Не удалось загрузить файл', 'error');
  } finally {
    progress.classList.add('d-none');
    state.uploading = false;
  }
}

function renderImageGallery() {
  const container = document.getElementById('image-gallery');
  if (!container) return;

  if (!state.images.length) {
    container.innerHTML = '';
    return;
  }

  container.innerHTML = state.images
    .map(
      (img, idx) => `
    <div class="col-4 col-md-3 position-relative" data-image-id="${img.id}">
      <div class="border rounded overflow-hidden" style="aspect-ratio: 1 / 1;">
        <img src="/uploads/listings/${img.filename}" alt=""
             style="width: 100%; height: 100%; object-fit: cover;">
      </div>
      ${
        idx === 0
          ? '<span class="badge text-bg-primary position-absolute" style="top: 4px; left: 4px; font-size: 10px;">Главное</span>'
          : ''
      }
      <button type="button"
              class="btn btn-sm btn-danger position-absolute"
              style="top: 4px; right: 4px; padding: 0 6px;"
              data-action="remove-image"
              data-id="${img.id}"
              title="Удалить">
        <i class="bi bi-x"></i>
      </button>
    </div>
  `,
    )
    .join('');

  container.querySelectorAll('[data-action="remove-image"]').forEach((btn) => {
    btn.addEventListener('click', () => onRemoveImage(btn.dataset.id));
  });
}

async function onRemoveImage(imageId) {
  const ok = await confirmDialog({
    title: 'Удаление изображения',
    message: 'Удалить это изображение?',
    confirmText: 'Удалить',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(`/classifieds/images/${imageId}`);
    state.images = state.images.filter((i) => i.id !== imageId);
    renderImageGallery();
    toast('Изображение удалено', 'success');
  } catch (e) {
    toast(e.message || 'Не удалось удалить', 'error');
  }
}
