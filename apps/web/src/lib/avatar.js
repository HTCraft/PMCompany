/**
 * Возвращает URL аватара пользователя.
 *
 * @param {object} user — объект с полями avatarSmall / avatarLarge
 * @param {'small'|'large'} size — размер
 * @returns {string|null}
 */
export function getAvatarUrl(user, size = 'small') {
  if (!user) return null;

  // Если backend уже отдал готовые URL-ы — используем их
  if (size === 'small' && user.avatarSmallUrl) return user.avatarSmallUrl;
  if (size === 'large' && user.avatarLargeUrl) return user.avatarLargeUrl;

  // Иначе строим из имён файлов
  if (size === 'small' && user.avatarSmall) {
    return `/uploads/avatars/${user.avatarSmall}`;
  }
  if (size === 'large' && user.avatarLarge) {
    return `/uploads/avatars/${user.avatarLarge}`;
  }

  return null;
}

/**
 * Возвращает инициалы пользователя для заглушки.
 * Если имя есть — первые буквы имени и фамилии.
 * Если нет — первая буква email.
 */
export function getUserInitials(user) {
  if (!user) return '?';

  const first = (user.firstName ?? '').trim();
  const last = (user.lastName ?? '').trim();

  if (first && last) {
    return (first.charAt(0) + last.charAt(0)).toUpperCase();
  }
  if (first) {
    return first.slice(0, 2).toUpperCase();
  }
  if (last) {
    return last.slice(0, 2).toUpperCase();
  }
  if (user.email) {
    return user.email.charAt(0).toUpperCase();
  }
  return '?';
}

/**
 * Рендерит HTML аватара — либо изображение, либо бейдж с инициалами.
 *
 * @param {object} user — объект пользователя
 * @param {object} options
 * @param {number} options.size — размер в px (по умолчанию 36)
 * @param {'small'|'large'} options.imageSize — какой размер аватара запрашивать
 * @param {string} options.bgClass — Bootstrap-класс фона бейджа (по умолчанию 'text-bg-secondary')
 * @param {string} options.textClass — класс текста (по умолчанию без изменений)
 * @param {string} options.extraClass — дополнительный класс
 * @returns {string}
 */
export function renderAvatar(user, options = {}) {
  const {
    size = 36,
    imageSize = 'small',
    bgClass = 'text-bg-secondary',
    textClass = '',
    extraClass = '',
  } = options;

  const url = getAvatarUrl(user, imageSize);

  if (url) {
    return `
      <img src="${url}"
           alt=""
           class="rounded-circle ${extraClass}"
           style="width: ${size}px; height: ${size}px; object-fit: cover;" />
    `;
  }

  const initials = getUserInitials(user);
  const fontSize = Math.round(size * 0.4);

  return `
    <div class="badge ${bgClass} rounded-circle d-flex align-items-center justify-content-center ${extraClass}"
         style="width: ${size}px; height: ${size}px; font-size: ${fontSize}px;">
      ${escapeHtml(initials)}
    </div>
  `;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}