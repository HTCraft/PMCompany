import { renderPublicNav } from '../lib/public-nav.js';
import { renderSidebar } from '../lib/layout.js';
import { isAuthenticated, getCurrentUser } from '../lib/auth.js';
import { apiGet } from '../lib/api.js';
import {
  escapeHtml,
  formatRelative,
  formatPrice,
  formatUserName,
} from '../lib/format.js';

(async function init() {
  // Тулбар + сайдбар
  await renderPublicNav({
    active: 'home',
    withSidebarToggle: true,
    withAppHeader: true,
  });

  const sidebarBox = document.getElementById('main-sidebar');
  if (sidebarBox) {
    sidebarBox.outerHTML = renderSidebar('home', getCurrentUser());
  }

  // Наполняем страницу параллельно
  await Promise.all([
    renderHero(),
    renderYourBlock(),
    renderSections(),
    loadLatestListings(),
    loadLatestTopics(),
  ]);
})();

// ============================================================
// Hero-блок
// ============================================================

function renderHero() {
  const hero = document.getElementById('home-hero');
  if (!hero) return;

  if (isAuthenticated()) {
    const user = getCurrentUser();
    const name =
      [user?.firstName, user?.lastName].filter(Boolean).join(' ') ||
      user?.email ||
      'пользователь';

    hero.innerHTML = `
      <div class="card-body">
        <h1 class="h3 mb-2">Здравствуйте, ${escapeHtml(name)}!</h1>
        <p class="text-muted mb-0">
          Рады видеть вас снова на портале «Меридиан». Ниже — сводка по вашим разделам.
        </p>
      </div>
    `;
  } else {
    hero.innerHTML = `
      <div class="card-body py-4">
        <h1 class="h3 mb-2">Добро пожаловать в «Меридиан»</h1>
        <p class="text-muted mb-3">
          Внутрикорпоративный портал для сотрудников: единая точка для общения,
          обмена информацией и работы с обращениями.
        </p>
        <div class="d-flex gap-2">
          <a href="/login.html" class="btn btn-primary">
            <i class="bi bi-box-arrow-in-right me-1"></i> Войти
          </a>
          <a href="/register.html" class="btn btn-outline-secondary">
            <i class="bi bi-person-plus me-1"></i> Регистрация
          </a>
        </div>
      </div>
    `;
  }
}

// ============================================================
// Блок «Ваше» (только авторизованным)
// ============================================================

async function renderYourBlock() {
  const box = document.getElementById('home-your');
  if (!box) return;

  if (!isAuthenticated()) {
    box.innerHTML = '';
    return;
  }

  let counters = {};
  let myTickets = 0;

  try {
    counters = await apiGet('/notifications/me/counters');
  } catch {
    counters = {};
  }

  try {
    const ticketsData = await apiGet('/tickets?scope=my&openOnly=true&limit=1');
    myTickets = ticketsData.total ?? 0;
  } catch {
    myTickets = 0;
  }

  const notifications =
    (counters.chat ?? 0) +
    (counters.forum ?? 0) +
    (counters.classifieds ?? 0) +
    (counters.system ?? 0);
  const chat = counters.chat ?? 0;

  box.innerHTML = `
    <div class="col-md-4">
      <a href="/notifications.html" class="card text-decoration-none text-body h-100">
        <div class="card-body d-flex align-items-center">
          <div class="fs-2 text-primary me-3"><i class="bi bi-bell"></i></div>
          <div>
            <div class="text-muted small">Уведомления</div>
            <div class="h4 mb-0">${notifications}</div>
          </div>
        </div>
      </a>
    </div>
    <div class="col-md-4">
      <a href="/tickets.html" class="card text-decoration-none text-body h-100">
        <div class="card-body d-flex align-items-center">
          <div class="fs-2 text-success me-3"><i class="bi bi-ticket-perforated"></i></div>
          <div>
            <div class="text-muted small">Мои заявки</div>
            <div class="h4 mb-0">${myTickets}</div>
          </div>
        </div>
      </a>
    </div>
    <div class="col-md-4">
      <a href="/chat.html" class="card text-decoration-none text-body h-100">
        <div class="card-body d-flex align-items-center">
          <div class="fs-2 text-info me-3"><i class="bi bi-chat-dots"></i></div>
          <div>
            <div class="text-muted small">Новые сообщения</div>
            <div class="h4 mb-0">${chat}</div>
          </div>
        </div>
      </a>
    </div>
  `;
}

// ============================================================
// Карточки разделов
// ============================================================

function renderSections() {
  const box = document.getElementById('home-sections');
  if (!box) return;

  const sections = [
    {
      href: '/tickets.html',
      icon: 'bi-ticket-perforated',
      color: 'text-success',
      title: 'Заявки',
      text: 'Создавайте обращения в поддержку, отслеживайте статус и получайте ответы в одном месте.',
    },
    {
      href: '/forum.html',
      icon: 'bi-chat-square-text',
      color: 'text-primary',
      title: 'Форум',
      text: 'Обсуждайте рабочие вопросы, делитесь опытом и находите ответы в сообществе коллег.',
    },
    {
      href: '/classifieds.html',
      icon: 'bi-megaphone',
      color: 'text-warning',
      title: 'Объявления',
      text: 'Публикуйте и просматривайте объявления по категориям: услуги, вакансии, покупка и продажа.',
    },
    {
      href: '/chat.html',
      icon: 'bi-chat-dots',
      color: 'text-info',
      title: 'Чат',
      text: 'Общайтесь в реальном времени в тематических комнатах, обменивайтесь файлами и получайте уведомления.',
    },
  ];

box.innerHTML = sections
    .map(
      (s) => `
      <div class="col-md-6 col-lg-3">
        <a href="${s.href}" class="card h-100 text-decoration-none text-body">
          <div class="card-body">
            <div class="d-flex align-items-center mb-2">
              <div class="fs-3 ${s.color} me-2">
                <i class="bi ${s.icon}"></i>
              </div>
              <h5 class="card-title mb-0">${s.title}</h5>
            </div>
            <p class="card-text small text-muted mb-0">${s.text}</p>
          </div>
        </a>
      </div>
    `,
    )
    .join('');
}

// ============================================================
// Последние объявления
// ============================================================

async function loadLatestListings() {
  const box = document.getElementById('home-listings');
  if (!box) return;

  try {
    const data = await apiGet('/classifieds?limit=3&sort=newest');
    const items = data.items ?? [];

    if (!items.length) {
      box.innerHTML = `
        <div class="text-center text-muted py-4 small">
          <i class="bi bi-inbox fs-4 d-block mb-2"></i>
          Объявлений пока нет
        </div>
      `;
      return;
    }

    box.innerHTML = `
      <div class="list-group list-group-flush">
        ${items.map(renderListingRow).join('')}
      </div>
    `;
  } catch {
    box.innerHTML = `
      <div class="text-center text-muted py-4 small">Не удалось загрузить</div>
    `;
  }
}

function renderListingRow(listing) {
  const img = listing.images?.[0];
  const imageUrl = img ? `/uploads/listings/${img.filename}` : null;
  const priceText = formatPrice(listing.price, listing.currency);

  return `
    <a href="/classifieds-listing.html?slug=${encodeURIComponent(listing.slug)}"
       class="list-group-item list-group-item-action d-flex align-items-center gap-3 py-3">
      ${
        imageUrl
          ? `<img src="${imageUrl}" alt="" style="width: 48px; height: 48px; object-fit: cover;" class="rounded" />`
          : `<div class="rounded bg-body-secondary d-flex align-items-center justify-content-center"
                  style="width: 48px; height: 48px;">
               <i class="bi bi-image text-muted"></i>
             </div>`
      }
      <div class="flex-grow-1 min-width-0">
        <div class="fw-medium text-truncate">${escapeHtml(listing.title)}</div>
        <div class="text-muted small text-truncate">
          ${escapeHtml(priceText)}
          ${listing.location ? ` · ${escapeHtml(listing.location)}` : ''}
        </div>
      </div>
      <div class="text-muted small text-end">${formatRelative(listing.publishedAt)}</div>
    </a>
  `;
}

// ============================================================
// Последние темы форума (из первых 3 категорий)
// ============================================================

async function loadLatestTopics() {
  const box = document.getElementById('home-topics');
  if (!box) return;

  try {
    const categories = await apiGet('/forum/categories');
    if (!categories.length) {
      box.innerHTML = `
        <div class="text-center text-muted py-4 small">
          <i class="bi bi-chat-square fs-4 d-block mb-2"></i>
          Тем пока нет
        </div>
      `;
      return;
    }

    const top = categories.slice(0, 3);
    const results = await Promise.all(
      top.map((c) =>
        apiGet(`/forum/categories/${encodeURIComponent(c.slug)}/topics`).catch(
          () => [],
        ),
      ),
    );

    const topics = results
      .flatMap((r) => (Array.isArray(r) ? r : r?.items ?? []))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 5);

    if (!topics.length) {
      box.innerHTML = `
        <div class="text-center text-muted py-4 small">
          <i class="bi bi-chat-square fs-4 d-block mb-2"></i>
          Тем пока нет
        </div>
      `;
      return;
    }

    box.innerHTML = `
      <div class="list-group list-group-flush">
        ${topics.map(renderTopicRow).join('')}
      </div>
    `;
  } catch {
    box.innerHTML = `
      <div class="text-center text-muted py-4 small">Не удалось загрузить</div>
    `;
  }
}

function renderTopicRow(topic) {
  const authorName =
    formatUserName(topic.author) || topic.author?.email || 'Аноним';
  const replies = topic._count?.posts ?? topic.postsCount ?? 0;

  return `
    <a href="/forum-topic.html?slug=${encodeURIComponent(topic.slug)}"
       class="list-group-item list-group-item-action py-3">
      <div class="d-flex justify-content-between align-items-start gap-2">
        <div class="flex-grow-1 min-width-0">
          <div class="fw-medium text-truncate">${escapeHtml(topic.title)}</div>
          <div class="text-muted small">
            ${escapeHtml(authorName)} · ${formatRelative(topic.createdAt)}
          </div>
        </div>
        <div class="text-muted small text-nowrap">
          <i class="bi bi-chat me-1"></i>${replies}
        </div>
      </div>
    </a>
  `;
}
