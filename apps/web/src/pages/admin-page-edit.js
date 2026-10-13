import { apiGet, apiPost, apiPatch } from '../lib/api.js';
import { requirePermission } from '../lib/guard.js';
import { toast, withLoading } from '../lib/ui.js';
import { renderLayout } from '../lib/layout.js';
import { renderMarkdown } from '../lib/markdown.js';
import { escapeHtml } from '../lib/format.js';

const state = {
  id: null,        // null = создание, иначе редактирование
  page: null,
};

(async function init() {
  try {
    const params = new URLSearchParams(window.location.search);
    state.id = params.get('id');

    const permission = state.id ? 'pages.update' : 'pages.create';
    await requirePermission(permission);

    if (state.id) {
      state.page = await apiGet(`/pages/${state.id}`);
    }

    const title = state.id ? 'Редактирование страницы' : 'Новая страница';
    renderLayout({
      title,
      activeMenu: 'pages',
      contentHtml: renderForm(state.page),
    });

    bindForm();
    bindPreviewToggle();
  } catch (e) {
    console.error(e);
  }
})();

function renderForm(page) {
  const slug = page?.slug ?? '';
  const title = page?.title ?? '';
  const content = page?.content ?? '';
  const excerpt = page?.excerpt ?? '';
  const status = page?.status ?? 'DRAFT';
  const metaTitle = page?.metaTitle ?? '';
  const metaDescription = page?.metaDescription ?? '';
  const ogImage = page?.ogImage ?? '';

  return `
    <form id="page-form" novalidate>
      <div class="row g-4">
        <div class="col-lg-8">
          <div class="card">
            <div class="card-body">
              <div class="mb-3">
                <label for="title" class="form-label">
                  Заголовок <span class="text-danger">*</span>
                </label>
                <input type="text" id="title" class="form-control"
                       maxlength="200" required value="${escapeHtml(title)}" />
              </div>

              <div class="mb-3">
                <label for="slug" class="form-label">
                  Slug (URL) <span class="text-danger">*</span>
                </label>
                <div class="input-group">
                  <span class="input-group-text">/page.html?slug=</span>
                  <input type="text" id="slug" class="form-control"
                         maxlength="100" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                         value="${escapeHtml(slug)}" />
                </div>
                <div class="form-text">
                  Только строчные латинские буквы, цифры и дефисы. Например: <code>about</code>, <code>our-team</code>.
                </div>
              </div>

              <div class="mb-3">
                <label for="excerpt" class="form-label">Краткое описание</label>
                <textarea id="excerpt" class="form-control" rows="2"
                          maxlength="500">${escapeHtml(excerpt)}</textarea>
                <div class="form-text">
                  Показывается в списке страниц и в SEO.
                </div>
              </div>

              <div class="mb-0">
                <div class="d-flex justify-content-between align-items-center mb-2">
                  <label for="content" class="form-label mb-0">
                    Содержимое (Markdown) <span class="text-danger">*</span>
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
                  <textarea id="content" class="form-control font-monospace"
                            rows="20" required>${escapeHtml(content)}</textarea>
                  <div class="form-text">
                    Поддерживается <a href="https://www.markdownguide.org/cheat-sheet/" target="_blank" rel="noopener">Markdown</a>:
                    заголовки, списки, ссылки, картинки, таблицы, код.
                  </div>
                </div>

                <div id="tab-preview" class="d-none">
                  <div class="border rounded p-3 markdown-content" id="preview-content"
                       style="min-height: 400px; background: var(--bs-body-bg);">
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="col-lg-4">
          <div class="card mb-3">
            <div class="card-header">
              <h5 class="card-title mb-0">Публикация</h5>
            </div>
            <div class="card-body">
              <label for="status" class="form-label">Статус</label>
              <select id="status" class="form-select">
                <option value="DRAFT" ${status === 'DRAFT' ? 'selected' : ''}>Черновик</option>
                <option value="PUBLISHED" ${status === 'PUBLISHED' ? 'selected' : ''}>Опубликовано</option>
                <option value="ARCHIVED" ${status === 'ARCHIVED' ? 'selected' : ''}>Архив</option>
              </select>
            </div>
            <div class="card-footer d-flex gap-2">
              <button type="submit" id="save-btn" class="btn btn-primary flex-fill">
                <i class="bi bi-check-lg me-1"></i>
                ${state.id ? 'Сохранить' : 'Создать'}
              </button>
              <a href="/admin/pages.html" class="btn btn-outline-secondary">
                Отмена
              </a>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h5 class="card-title mb-0">SEO</h5>
            </div>
            <div class="card-body">
              <div class="mb-3">
                <label for="metaTitle" class="form-label">Meta Title</label>
                <input type="text" id="metaTitle" class="form-control"
                       maxlength="200" value="${escapeHtml(metaTitle)}" />
              </div>
              <div class="mb-3">
                <label for="metaDescription" class="form-label">Meta Description</label>
                <textarea id="metaDescription" class="form-control" rows="3"
                          maxlength="500">${escapeHtml(metaDescription)}</textarea>
              </div>
              <div class="mb-0">
                <label for="ogImage" class="form-label">OG Image URL</label>
                <input type="url" id="ogImage" class="form-control"
                       maxlength="500" value="${escapeHtml(ogImage)}" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </form>
  `;
}

function bindForm() {
  const form = document.getElementById('page-form');
  const saveBtn = document.getElementById('save-btn');
  const titleInput = document.getElementById('title');
  const slugInput = document.getElementById('slug');

  // Автогенерация slug из заголовка (только при создании, только латиница)
  if (!state.id) {
    titleInput.addEventListener('blur', () => {
      if (slugInput.value) return;
      const slug = slugify(titleInput.value);
      if (slug) slugInput.value = slug;
    });
  }

  form.addEventListener(
    'submit',
    withLoading(saveBtn, async (event) => {
      event.preventDefault();

      const payload = {
        title: document.getElementById('title').value.trim(),
        slug: document.getElementById('slug').value.trim(),
        content: document.getElementById('content').value,
        excerpt: document.getElementById('excerpt').value.trim() || undefined,
        status: document.getElementById('status').value,
        metaTitle: document.getElementById('metaTitle').value.trim() || undefined,
        metaDescription:
          document.getElementById('metaDescription').value.trim() || undefined,
        ogImage: document.getElementById('ogImage').value.trim() || undefined,
      };

      if (!payload.title || !payload.slug || !payload.content) {
        toast('Заполните обязательные поля', 'error');
        return;
      }

      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(payload.slug)) {
        toast('Slug может содержать только строчные латинские буквы, цифры и дефисы', 'error');
        return;
      }

      try {
        if (state.id) {
          await apiPatch(`/pages/${state.id}`, payload);
          toast('Страница сохранена', 'success');
        } else {
          await apiPost('/pages', payload);
          toast('Страница создана', 'success');
        }
        window.location.href = '/admin/pages.html';
      } catch (e) {
        toast(e.message || 'Не удалось сохранить страницу', 'error');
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

function slugify(str) {
  const map = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh',
    з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
    п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts',
    ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  };

  return String(str)
    .toLowerCase()
    .split('')
    .map((ch) => map[ch] ?? ch)
    .join('')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}
