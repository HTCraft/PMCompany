/**
 * Форматирует цену с валютой.
 * @param {number|string|null|undefined} price
 * @param {string} currency — код валюты: 'RUB', 'USD', 'EUR'
 * @returns {string}
 */
export function formatPrice(price, currency = 'RUB') {
  if (price === null || price === undefined || price === '') {
    return 'Договорная';
  }

  const num = Number(price);
  if (isNaN(num)) return 'Договорная';

  const formatted = num.toLocaleString('ru-RU', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  switch (currency) {
    case 'USD':
      return `$ ${formatted}`;
    case 'EUR':
      return `€ ${formatted}`;
    case 'RUB':
    default:
      return `${formatted} ₽`;
  }
}

/**
 * Форматирует дату в локализованную строку.
 */
export function formatDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('ru-RU', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

/**
 * Форматирует дату и время.
 */
export function formatDateTime(value) {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('ru-RU', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Относительное время: «5 минут назад», «2 дня назад», «12.09.2026».
 */
export function formatRelative(value) {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '';

  const now = new Date();
  const diffMs = now - d;
  const diffMin = Math.floor(diffMs / 60000);

  if (diffMin < 1) return 'только что';
  if (diffMin < 60) return `${diffMin} мин. назад`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} ч. назад`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} дн. назад`;

  return formatDate(value);
}

/**
 * Имя пользователя: «Иван Иванов» или email.
 */
export function formatUserName(user) {
  if (!user) return 'Аноним';
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ');
  return name || user.email || 'Аноним';
}

/**
 * Склонение существительных по числу.
 * pluralize(5, 'объявление', 'объявления', 'объявлений') → 'объявлений'
 */
export function pluralize(count, one, few, many) {
  const n = Math.abs(count) % 100;
  const n1 = n % 10;
  if (n > 10 && n < 20) return many;
  if (n1 > 1 && n1 < 5) return few;
  if (n1 === 1) return one;
  return many;
}

/**
 * Экранирование HTML.
 */
export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

