import { apiGet, apiPost } from '../lib/api.js';
import { isAuthenticated, getCurrentUser } from '../lib/auth.js';
import { formatPrice, formatRelative, pluralize, escapeHtml } from '../lib/format.js';
import { renderPublicNav } from '../lib/public-nav.js';
import { renderSidebar } from '../lib/layout.js';

const state = {
  page: 1,
  limit: 12,
  total: 0,
  pages: 0,
  categories: [],
  search: '',
  categorySlug: '',
  priceMin: '',
  priceMax: '',
  sort: 'newest',
};

(async function init() {
  await renderPublicNav({
    active: 'classifieds',
    withSidebarToggle: true,
    withAppHeader: true,
  });

  const sidebarBox = document.getElementById('main-sidebar');
  if (sidebarBox) {
    sidebarBox.outerHTML = renderSidebar('classifieds', getCurrentUser());
  }

  updateNewListingButton();
  bindFilters();
  await Promise.all([loadCategories(), loadListings()]);
})();



function updateNewListingButton() {
  const btn = document.getElementById('new-listing-btn');
  if (isAuthenticated()) {
    btn.style.display = 'inline-block';
  }
}

// ============================================================
// Фильтры
// ============================================================

function bindFilters() {
  const searchInput = document.getElementById('search-input');
  const categoryFilter = document.getElementById('category-filter');
  const priceMin = document.getElementById('price-min');
  const priceMax = document.getElementById('price-max');
  const sortFilter = document.getElementById('sort-filter');
  const resetBtn = document.getElementById('reset-filters-btn');

  let searchTimer;

  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = searchInput.value.trim();
      state.page = 1;
      loadListings();
    }, 400);
  });

  categoryFilter.addEventListener('change', () => {
    state.categorySlug = categoryFilter.value;
    state.page = 1;
    loadListings();
  });

  const onPriceChange = () => {
    state.priceMin = priceMin.value;
    state.priceMax = priceMax.value;
    state.page = 1;
    loadListings();
  };
  priceMin.addEventListener('change', onPriceChange);
  priceMax.addEventListener('change', onPriceChange);

  sortFilter.addEventListener('change', () => {
    state.sort = sortFilter.value;
    state.page = 1;
    loadListings();
  });

  resetBtn.addEventListener('click', () => {
    searchInput.value = '';
    categoryFilter.value = '';
    priceMin.value = '';
    priceMax.value = '';
    sortFilter.value = 'newest';
    state.search = '';
    state.categorySlug = '';
    state.priceMin = '';
    state.priceMax = '';
    state.sort = 'newest';
    state.page = 1;
    loadListings();
  });
}

// ============================================================
// Категории
// ============================================================

async function loadCategories() {
  try {
    state.categories = await apiGet('/classifieds/categories');
    renderCategoryOptions();
  } catch (e) {
    console.error('Не удалось загрузить категории:', e);
  }
}

function renderCategoryOptions() {
  const select = document.getElementById('category-filter');
  const options = state.categories
    .map(
      (c) =>
        `<option value="${escapeHtml(c.slug)}">${escapeHtml(c.title)} (${c._count?.listings ?? 0})</option>`,
    )
    .join('');
  select.innerHTML = `<option value="">Все категории</option>${options}`;

  // Восстанавливаем выбранное значение, если было
  if (state.categorySlug) {
    select.value = state.categorySlug;
  }
}

// ============================================================
// Объявления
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
    sort: state.sort,
  });
  if (state.search) params.set('search', state.search);
  if (state.categorySlug) params.set('categorySlug', state.categorySlug);
  if (state.priceMin) params.set('priceMin', state.priceMin);
  if (state.priceMax) params.set('priceMax', state.priceMax);

  try {
    const data = await apiGet(`/classifieds?${params.toString()}`);
    state.total = data.total;
    state.pages = data.pages;

    renderResults(data);
    renderPagination(data);
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger">${escapeHtml(e.message)}</div>
    `;
    document.getElementById('results-info').textContent = '';
    document.getElementById('pagination-container').innerHTML = '';
  }
}

function renderResults(data) {
  const container = document.getElementById('listings-container');
  const infoEl = document.getElementById('results-info');

  infoEl.textContent = data.total
    ? `${data.total} ${pluralize(data.total, 'объявление', 'объявления', 'объявлений')}`
    : '';

  if (!data.items.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-5">
        <i class="bi bi-inbox fs-1"></i>
        <p class="mt-2">Объявлений не найдено</p>
        <p class="small">Попробуйте изменить фильтры или создайте первое объявление.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="row g-3">
      ${data.items.map(renderListingCard).join('')}
    </div>
  `;
}

function renderListingCard(listing) {
  const img = listing.images?.[0];
  const imageUrl = img ? `/uploads/listings/${img.filename}` : null;
  const priceText = formatPrice(listing.price, listing.currency);

  return `
    <div class="col-md-6 col-lg-4">
      <a href="/classifieds-listing.html?slug=${encodeURIComponent(listing.slug)}"
         class="card h-100 text-decoration-none text-body">
        ${
          imageUrl
            ? `<img src="${imageUrl}" class="card-img-top" alt="${escapeHtml(listing.title)}"
                    style="height: 180px; object-fit: cover;">`
            : `<div class="card-img-top bg-body-secondary d-flex align-items-center justify-content-center"
                    style="height: 180px;">
                 <i class="bi bi-image fs-1 text-muted"></i>
               </div>`
        }
        <div class="card-body d-flex flex-column">
          <h6 class="card-title mb-2">${escapeHtml(listing.title)}</h6>
          <p class="card-text text-muted small mb-2 flex-grow-1">
            ${escapeHtml(truncate(listing.description, 80))}
          </p>
          <div class="d-flex justify-content-between align-items-end">
            <div>
              <div class="fw-bold text-primary">${escapeHtml(priceText)}</div>
              ${
                listing.location
                  ? `<div class="small text-muted"><i class="bi bi-geo-alt"></i> ${escapeHtml(listing.location)}</div>`
                  : ''
              }
            </div>
            <div class="small text-muted text-end">
              ${formatRelative(listing.publishedAt)}
            </div>
          </div>
        </div>
      </a>
    </div>
  `;
}

function renderPagination(data) {
  const container = document.getElementById('pagination-container');
  if (data.pages <= 1) {
    container.innerHTML = '';
    return;
  }

  const prevDisabled = data.page <= 1 ? 'disabled' : '';
  const nextDisabled = data.page >= data.pages ? 'disabled' : '';

  container.innerHTML = `
    <nav>
      <ul class="pagination justify-content-center mb-0">
        <li class="page-item ${prevDisabled}">
          <button class="page-link" data-page="${data.page - 1}">
            <i class="bi bi-chevron-left"></i>
          </button>
        </li>
        <li class="page-item disabled">
          <span class="page-link">
            Стр. ${data.page} из ${data.pages}
          </span>
        </li>
        <li class="page-item ${nextDisabled}">
          <button class="page-link" data-page="${data.page + 1}">
            <i class="bi bi-chevron-right"></i>
          </button>
        </li>
      </ul>
    </nav>
  `;

  container.querySelectorAll('[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.page = parseInt(btn.dataset.page, 10);
      loadListings();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

function truncate(str, n) {
  return String(str).length > n ? String(str).slice(0, n) + '…' : String(str);
}
