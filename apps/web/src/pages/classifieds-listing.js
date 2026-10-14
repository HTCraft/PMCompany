import { apiGet } from '../lib/api.js';
import {
  getCurrentUser,
  isAuthenticated,
} from '../lib/auth.js';
import {
  formatPrice,
  formatDateTime,
  formatUserName,
  escapeHtml,
} from '../lib/format.js';
import { renderMarkdown } from '../lib/markdown.js';
import { renderPublicNav } from '../lib/public-nav.js';
import { renderSidebar } from '../lib/layout.js';

const state = {
  slug: null,
  listing: null,
  activeImageIndex: 0,
};

(async function init() {
  const params = new URLSearchParams(window.location.search);
  state.slug = params.get('slug');

  if (!state.slug) {
    showFatal('Не указано объявление');
    return;
  }

  // в начале init():
  await renderPublicNav({
    active: 'classifieds',           // или 'classifieds' — по смыслу страницы
    withSidebarToggle: true,
    withAppHeader: true,
  });

  const sidebarBox = document.getElementById('main-sidebar');
  if (sidebarBox) {
    sidebarBox.outerHTML = renderSidebar('forum', getCurrentUser());
  }

  try {
    state.listing = await apiGet(
      `/classifieds/by-slug/${encodeURIComponent(state.slug)}`,
    );
    document.title = `${state.listing.title} — Меридиан`;
    renderListing();
  } catch (e) {
    if (e.message?.includes('404') || e.message?.includes('не найдено')) {
      showFatal('Объявление не найдено или снято с публикации');
    } else {
      showFatal(e.message);
    }
  }
})();


// ============================================================
// Рендер объявления
// ============================================================

function renderListing() {
  const listing = state.listing;
  const container = document.getElementById('listing-container');

  const isAuthor =
    isAuthenticated() && getCurrentUser()?.id === listing.authorId;
  const hasImages = listing.images?.length > 0;

  container.innerHTML = `
    <nav aria-label="breadcrumb">
      <ol class="breadcrumb">
        <li class="breadcrumb-item"><a href="/classifieds.html">Объявления</a></li>
        <li class="breadcrumb-item">
          <a href="/classifieds.html?categorySlug=${encodeURIComponent(listing.category.slug)}">
            ${escapeHtml(listing.category.title)}
          </a>
        </li>
        <li class="breadcrumb-item active" aria-current="page">
          ${escapeHtml(truncate(listing.title, 60))}
        </li>
      </ol>
    </nav>

    ${isAuthor ? renderAuthorActions() : ''}

    <div class="row g-4">
      <!-- Галерея -->
      <div class="col-lg-7">
        <div class="card">
          <div class="card-body p-0" id="gallery-container">
            ${hasImages ? renderGallery() : renderNoImagePlaceholder()}
          </div>
        </div>
      </div>

      <!-- Информация -->
      <div class="col-lg-5">
        <div class="card">
          <div class="card-body">
            <h1 class="h3 mb-3">${escapeHtml(listing.title)}</h1>

            <div class="mb-4">
              <span class="display-6 text-primary">
                ${escapeHtml(formatPrice(listing.price, listing.currency))}
              </span>
            </div>

            <ul class="list-unstyled text-muted small mb-4">
              <li class="mb-2">
                <i class="bi bi-tag me-2"></i>
                <a href="/classifieds.html?categorySlug=${encodeURIComponent(listing.category.slug)}"
                   class="text-decoration-none">
                  ${escapeHtml(listing.category.title)}
                </a>
              </li>
              ${
                listing.location
                  ? `
                <li class="mb-2">
                  <i class="bi bi-geo-alt me-2"></i>
                  ${escapeHtml(listing.location)}
                </li>
              `
                  : ''
              }
              <li class="mb-2">
                <i class="bi bi-calendar me-2"></i>
                Опубликовано: ${formatDateTime(listing.publishedAt ?? listing.createdAt)}
              </li>
              <li class="mb-2">
                <i class="bi bi-eye me-2"></i>
                Просмотров: ${listing.viewsCount}
              </li>
              <li>
                <i class="bi bi-person me-2"></i>
                Автор: ${escapeHtml(formatUserName(listing.author))}
              </li>
            </ul>

            <!-- Контакты -->
            ${renderContacts(listing)}
          </div>
        </div>
      </div>
    </div>

    <!-- Описание -->
    <div class="row mt-4">
      <div class="col-lg-7">
        <div class="card">
          <div class="card-header">
            <h5 class="card-title mb-0">
              <i class="bi bi-file-text me-2"></i> Описание
            </h5>
          </div>
          <div class="card-body markdown-content">
            ${renderMarkdown(listing.description)}
          </div>
        </div>
      </div>
    </div>
  `;

  bindGallery();
  bindContacts();
  bindAuthorActions();
}

// ============================================================
// Галерея
// ============================================================

function renderGallery() {
  const images = state.listing.images;
  const activeIdx = state.activeImageIndex;
  const active = images[activeIdx];
  const activeUrl = `/uploads/listings/${active.filename}`;

  return `
    <div>
      <img src="${activeUrl}" alt="${escapeHtml(state.listing.title)}"
           class="w-100 d-block" id="gallery-main"
           style="max-height: 500px; object-fit: contain; background: var(--bs-tertiary-bg);">
    </div>
    ${
      images.length > 1
        ? `
      <div class="d-flex gap-2 p-2 flex-wrap border-top">
        ${images
          .map(
            (img, idx) => `
          <button type="button" class="btn p-0 border ${idx === activeIdx ? 'border-primary border-2' : ''}"
                  data-image-index="${idx}" style="width: 70px; height: 70px; overflow: hidden;">
            <img src="/uploads/listings/${img.filename}" alt=""
                 style="width: 100%; height: 100%; object-fit: cover;">
          </button>
        `,
          )
          .join('')}
      </div>
    `
        : ''
    }
  `;
}

function renderNoImagePlaceholder() {
  return `
    <div class="d-flex align-items-center justify-content-center"
         style="height: 400px; background: var(--bs-tertiary-bg);">
      <i class="bi bi-image fs-1 text-muted"></i>
    </div>
  `;
}

function bindGallery() {
  const container = document.getElementById('gallery-container');
  if (!container) return;

  container.querySelectorAll('[data-image-index]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeImageIndex = parseInt(btn.dataset.imageIndex, 10);
      container.innerHTML = renderGallery();
      bindGallery();
    });
  });
}

// ============================================================
// Контакты
// ============================================================

function renderContacts(listing) {
  const hasPhone = !!listing.contactPhone;
  const hasEmail = !!listing.contactEmail;

  if (!hasPhone && !hasEmail) {
    return `
      <div class="alert alert-info mb-0">
        <i class="bi bi-info-circle me-2"></i>
        Автор не указал контактные данные.
      </div>
    `;
  }

  return `
    <div class="border-top pt-3">
      <h6 class="mb-3">Контакты</h6>

      ${
        hasPhone
          ? `
        <div class="mb-2">
          <button type="button" id="show-phone-btn" class="btn btn-primary w-100">
            <i class="bi bi-telephone me-2"></i> Показать телефон
          </button>
          <div id="phone-revealed" class="d-none">
            <a href="tel:${escapeHtml(listing.contactPhone)}"
               class="btn btn-success w-100">
              <i class="bi bi-telephone-fill me-2"></i>
              ${escapeHtml(listing.contactPhone)}
            </a>
          </div>
        </div>
      `
          : ''
      }

      ${
        hasEmail
          ? `
        <a href="mailto:${escapeHtml(listing.contactEmail)}"
           class="btn btn-outline-primary w-100 mb-2">
          <i class="bi bi-envelope me-2"></i>
          Написать на email
        </a>
      `
          : ''
      }
    </div>
  `;
}

function bindContacts() {
  const showPhoneBtn = document.getElementById('show-phone-btn');
  if (!showPhoneBtn) return;

  showPhoneBtn.addEventListener('click', () => {
    document.getElementById('phone-revealed').classList.remove('d-none');
    showPhoneBtn.classList.add('d-none');
  });
}

// ============================================================
// Действия автора
// ============================================================

function renderAuthorActions() {
  const listing = state.listing;

  const actions = [];

  actions.push(`
    <a href="/my-listings-edit.html?id=${listing.id}"
       class="btn btn-outline-secondary btn-sm">
      <i class="bi bi-pencil me-1"></i> Редактировать
    </a>
  `);

  if (listing.status === 'DRAFT' || listing.status === 'REJECTED') {
    actions.push(`
      <button type="button" class="btn btn-primary btn-sm" id="submit-btn">
        <i class="bi bi-send me-1"></i> Отправить на модерацию
      </button>
    `);
  }

  if (listing.status === 'PUBLISHED') {
    actions.push(`
      <button type="button" class="btn btn-success btn-sm" id="sold-btn">
        <i class="bi bi-check-lg me-1"></i> Пометить как продано
      </button>
    `);
  }

  if (listing.status !== 'ARCHIVED') {
    actions.push(`
      <button type="button" class="btn btn-outline-secondary btn-sm" id="archive-btn">
        <i class="bi bi-archive me-1"></i> В архив
      </button>
    `);
  }

  if (listing.status === 'REJECTED' && listing.moderationNote) {
    actions.push(`
      <div class="alert alert-warning w-100 mt-2 mb-0">
        <strong>Причина отклонения:</strong>
        ${escapeHtml(listing.moderationNote)}
      </div>
    `);
  }

  return `
    <div class="d-flex gap-2 flex-wrap mb-3">
      ${actions.join('')}
    </div>
  `;
}

function bindAuthorActions() {
  const submitBtn = document.getElementById('submit-btn');
  const soldBtn = document.getElementById('sold-btn');
  const archiveBtn = document.getElementById('archive-btn');

  if (submitBtn) {
    submitBtn.addEventListener('click', () => authorAction('submit'));
  }
  if (soldBtn) {
    soldBtn.addEventListener('click', () => authorAction('sold'));
  }
  if (archiveBtn) {
    archiveBtn.addEventListener('click', () => authorAction('archive'));
  }
}

async function authorAction(action) {
  const id = state.listing.id;
  const url = `/classifieds/my/${id}/${action}`;

  try {
    const { apiPost } = await import('../lib/api.js');
    await apiPost(url, {});
    window.location.reload();
  } catch (e) {
    const { toast } = await import('../lib/ui.js');
    toast(e.message || 'Не удалось выполнить действие', 'error');
  }
}

// ============================================================
// Вспомогательные
// ============================================================

function showFatal(message) {
  document.getElementById('listing-container').innerHTML = `
    <div class="text-center py-5">
      <h1 class="display-4 text-muted">Объявление</h1>
      <p class="lead">${escapeHtml(message)}</p>
      <a href="/classifieds.html" class="btn btn-primary">К списку объявлений</a>
    </div>
  `;
}

function truncate(str, n) {
  return String(str).length > n ? String(str).slice(0, n) + '…' : String(str);
}
